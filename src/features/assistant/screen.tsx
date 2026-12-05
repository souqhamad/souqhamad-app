import { useFeedback } from "../../ui/feedback";
import { createThemedStyles, useTheme } from "../../ui/theme-context";
import React, { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { AppState, Keyboard, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { ChatKeyboardLayout } from "../../ui/chat-keyboard-layout";
import { router, useFocusEffect } from "expo-router";
import * as Crypto from "expo-crypto";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { apiFetch, getApiBaseUrl, getSessionToken } from "../../core/api";
import { useAuth } from "../../core/auth";
import { aiConsentHeader, useAiConsent } from "../../core/ai-consent";
import { userMessage } from "../../core/errors";
import { AppText, Button, Card, EmptyState, Field, Icon, LoadingState, PageHeader, Screen } from "../../ui";
import { clearAssistantHistory, readAssistantHistory, writeAssistantHistory } from "./history";
import { selectAssistantContext } from "./context";
import { createConversationBottomAnchor } from "../conversations/bottom-anchor";

export function AssistantScreen() {
  const { user, status } = useAuth();
  if (status === "loading") return <Screen><LoadingState /></Screen>;
  if (!user) return (
    <Screen>
      <PageHeader title="حمد، مساعدك في السوق" back />
      <EmptyState
        title="كيف أساعدك؟"
        message="سجّل دخولك لسؤال حمد عن استخدام التطبيق، أو اطّلع على سياسات السوق."
        icon="sparkles-outline"
        action={<Button title="تسجيل الدخول" onPress={() => router.push("/auth")} />}
      />
      <View style={{ gap: 8, padding: 18 }}>
        <Button title="كيف تعمل رسوم المنصة؟" variant="secondary" onPress={() => router.push("/policies/commissions")} />
        <Button title="شروط وسياسة الإعلانات" variant="ghost" onPress={() => router.push("/policies/listings")} />
      </View>
    </Screen>
  );
  return <Conversation key={user.id} ownerId={user.id} />;
}

function Conversation({ ownerId }: { ownerId: string }) {
  const aiConsent = useAiConsent(ownerId);
  const feedback = useFeedback();
  const { colors } = useTheme();
  const s = useStyles();
  const [text, setText] = useState("");
  const [ready, setReady] = useState(false);
  const [historyError, setHistoryError] = useState(false);
  const conversationId = useRef(Crypto.randomUUID());
  const tokenAtMount = useRef(getSessionToken());
  const mounted = useRef(true);
  const composerFocused = useRef(false);
  const cancelPendingReset = useRef<(() => void) | null>(null);
  const sendPending = useRef(false);
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  const bottomAnchor = useMemo(() => createConversationBottomAnchor(ownerId), [ownerId]);

  const transport = useMemo(
    () =>
      // eslint-disable-next-line react-hooks/refs -- Callbacks read refs only when a request is sent.
      new DefaultChatTransport({
        api: `${getApiBaseUrl()}/api/chat`,
        fetch: (async (_url, init) => {
          if (!mounted.current || getSessionToken() !== tokenAtMount.current)
            throw new Error("تغيّر الحساب. افتح المحادثة من جديد.");
          const response = await apiFetch("/api/chat", init as RequestInit);
          if (!response.ok) {
            const failure = await response.json().catch(() => null) as { error?: string } | null;
            throw new Error(
              failure?.error === "ai_consent_required"
                ? "راجع موافقة مشاركة البيانات من حسابي، ثم أعد المحاولة."
                : response.status === 429
                  ? "طلبات كثيرة. انتظر قليلًا ثم أعد المحاولة."
                  : response.status === 409
                    ? "تغيّر الحساب. افتح المحادثة من جديد."
                    : "تعذر الاتصال بحمد. حاول بعد قليل.",
            );
          }
          if (!response.headers.get("content-type")?.includes("text/event-stream"))
            throw new Error("استجابة المحادثة غير صالحة. حاول بعد قليل.");
          return response;
        }) as typeof globalThis.fetch,
        prepareSendMessagesRequest: ({ messages, headers }) => ({
          headers: { ...headers, Authorization: `Bearer ${tokenAtMount.current}` },
          body: {
            messages: selectAssistantContext(messages),
            chatOwnerId: ownerId,
            chatConversationId: conversationId.current,
          },
        }),
      }),
    [ownerId],
  );
  const { messages, sendMessage, status, error, setMessages, stop } = useChat({
    id: `hamad-native:${ownerId}`,
    transport,
    throttle: 50,
  });
  const busy = status === "submitted" || status === "streaming";

  useFocusEffect(useCallback(() => () => cancelPendingReset.current?.(), []));

  useEffect(() => {
    mounted.current = true;
    let cancelled = false;
    void readAssistantHistory(ownerId).then((saved) => {
      if (cancelled) return;
      if (saved) {
        conversationId.current = saved.conversationId;
        setMessages(saved.messages);
      }
      setReady(true);
    });
    return () => {
      cancelled = true;
      mounted.current = false;
      void stop();
    };
  }, [ownerId, setMessages, stop]);
  useEffect(() => {
    if (!ready || busy || !messages.length) return;
    const timer = setTimeout(() => {
      if (mounted.current)
        void writeAssistantHistory(ownerId, { conversationId: conversationId.current, messages }).catch(() => setHistoryError(true));
    }, 350);
    return () => clearTimeout(timer);
  }, [ownerId, messages, busy, ready]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (next) => {
      if (next !== "active") void stop();
    });
    return () => sub.remove();
  }, [stop]);

  const send = async () => {
    const message = text.trim();
    if (sendPending.current || busy || !ready || !message) return;
    sendPending.current = true;
    try {
      if (!(await aiConsent.request()) || !mounted.current || getSessionToken() !== tokenAtMount.current) return;
      bottomAnchor.followLatest();
      setText("");
      await sendMessage({ text: message }, { headers: { [aiConsentHeader]: aiConsent.version } });
    } finally {
      sendPending.current = false;
    }
  };
  const confirmReset = () =>
    feedback.alert("محادثة جديدة", "سيُمسح النص المحفوظ لهذه المحادثة من هذا الجهاز.", [
      { text: "إلغاء", style: "cancel" },
      { text: "ابدأ من جديد", onPress: () => {
        void stop();
        conversationId.current = Crypto.randomUUID();
        setMessages([]);
        setText("");
        void clearAssistantHistory(ownerId).catch(error => {
          setHistoryError(true);
          feedback.error(error, "بدأت محادثة جديدة، وتعذّر مسح السجل المحفوظ على الجهاز.");
        });
      } },
    ]);

  const reset = () => {
    if (cancelPendingReset.current) return;
    const waitForKeyboard = Platform.OS !== "web" && (Keyboard.isVisible() || composerFocused.current);
    if (!waitForKeyboard) {
      Keyboard.dismiss();
      confirmReset();
      return;
    }

    const open = () => {
      if (cancelPendingReset.current !== cancel) return;
      cancel();
      confirmReset();
    };
    const listener = Keyboard.addListener("keyboardDidHide", open);
    // A hardware keyboard or older Android window may not emit a hide event.
    const fallback = setTimeout(open, 600);
    const cancel = () => {
      listener.remove();
      clearTimeout(fallback);
      cancelPendingReset.current = null;
    };
    cancelPendingReset.current = cancel;
    Keyboard.dismiss();
  };

  return (
    <Screen scroll={false}>
      <PageHeader title="حمد" subtitle="مساعدك في استخدام سوق حمد" back right={
        <Button title="جديدة" variant="ghost" icon="add-outline" onPress={reset} disabled={!ready} />
      } />
      <ChatKeyboardLayout>
        <ScrollView
          ref={list}
          style={s.messageList}
          contentContainerStyle={s.messages}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustContentInsets={false}
          automaticallyAdjustKeyboardInsets={false}
          contentInsetAdjustmentBehavior="never"
          {...(Platform.OS === "web" ? {
            onWheel: () => bottomAnchor.noteUserIntent(),
            onTouchMove: () => bottomAnchor.noteUserIntent(),
            onKeyDown: (event: unknown) => {
              const key = event && typeof event === "object" && "key" in event ? event.key : null;
              if (typeof key === "string" && ["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(key))
                bottomAnchor.noteUserIntent();
            },
          } : {})}
          onLayout={event => {
            if (bottomAnchor.measureViewport(event.nativeEvent.layout.height))
              list.current?.scrollToEnd({ animated: false });
          }}
          onContentSizeChange={(_width, height) => {
            if (bottomAnchor.measureContent(height))
              list.current?.scrollToEnd({ animated: false });
          }}
          onScroll={event => bottomAnchor.observe(event.nativeEvent)}
          onScrollBeginDrag={event => bottomAnchor.beginDrag(event.nativeEvent)}
          onScrollEndDrag={event => bottomAnchor.endDrag(event.nativeEvent)}
          onMomentumScrollBegin={() => bottomAnchor.beginMomentum()}
          onMomentumScrollEnd={event => bottomAnchor.endMomentum(event.nativeEvent)}
          scrollEventThrottle={100}
        >
          {!ready ? <LoadingState /> : !messages.length ? (
            <View style={s.hero}>
              <View style={s.logo}><Icon name="sparkles" size={34} color={colors.primary} /></View>
              <AppText variant="title">هلا، أنا حمد</AppText>
              <AppText color={colors.muted} style={{ textAlign: "center" }}>
                اسألني عن استخدام سوق حمد، مثل طريقة نشر إعلان أو حساب عمولة المنصة.
              </AppText>
            </View>
          ) : messages.map(message => (
            <View
              key={message.id}
              testID={message.role === "user" ? "hamad-user-message" : "hamad-assistant-message"}
              style={message.role === "user" ? s.user : s.assistant}
            >
              {message.parts.map((part, index) => part.type === "text" && (
                <AssistantText key={index} text={part.text} user={message.role === "user"} />
              ))}
            </View>
          ))}
          {busy && <View style={s.typing}>
            <Icon name="sparkles-outline" color={colors.primary} size={18} />
            <AppText variant="caption" color={colors.muted}>حمد يجهّز الرد بعد التحقق…</AppText>
          </View>}
          {!!error && <Card style={{ backgroundColor: colors.dangerSoft }}>
            <AppText color={colors.danger}>{userMessage(error, "تعذّر إكمال الرد. أعد المحاولة.")}</AppText>
          </Card>}
        </ScrollView>
        <View style={s.composer}>
          <View style={s.inputRow}>
            <View style={s.grow}>
              <Field value={text} onChangeText={setText} placeholder="اسأل حمد…" multiline maxLength={12_000}
                onFocus={() => { composerFocused.current = true; }}
                onBlur={() => { composerFocused.current = false; }}
                editable={ready && !busy} style={{ minHeight: 52, maxHeight: 130 }} />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={busy ? "إيقاف الرد" : "إرسال الرسالة"}
              disabled={!ready || (!busy && !text.trim())}
              onPress={() => (busy ? void stop() : void send())}
              style={[s.send, !ready && { opacity: 0.4 }]}
            >
              <Icon name={busy ? "stop" : "arrow-up"} color={colors.onPrimary} size={23} />
            </Pressable>
          </View>
          {historyError && <AppText variant="caption" color={colors.danger}>
            تعذّر حفظ سجل المحادثة على الجهاز.
          </AppText>}
        </View>
      </ChatKeyboardLayout>
    </Screen>
  );
}


function AssistantText({ text, user }: { text: string; user: boolean }) {
  const { colors } = useTheme();
  const s = useStyles();
  const safe = text
    .replace(/\[\[SMARTSTORE_GOOGLE_AUTH_REQUIRED\]\]/g, "")
    .trim();
  const pattern = /\[([^\]]+)\]\((\/[^\s)]+)\)/g;
  const pieces: React.ReactNode[] = [];
  let cursor = 0;
  for (const match of safe.matchAll(pattern)) {
    pieces.push(safe.slice(cursor, match.index));
    const path = match[2];
    const mapped: Record<string, string> = {
      "/": "/(tabs)",
      "/account/listings": "/(tabs)/listings",
      "/account": "/(tabs)/account",
      "/conversations": "/(tabs)/messages",
      "/favorites": "/(tabs)/favorites",
      "/terms": "/policies/terms",
      "/privacy": "/policies/privacy",
      "/listing-policy": "/policies/listings",
      "/commission-policy": "/policies/commissions",
      "/delete-account": "/policies/deletion",
    };
    const target = mapped[path] ?? path;
    const allowed =
      Object.values(mapped).includes(target) ||
      target === "/create/manual" ||
      target === "/notifications" ||
      target === "/account/follows" ||
      /^\/listings\/[A-Za-z0-9_-]+$/.test(target) ||
      /^\/policies\/[A-Za-z0-9_-]+$/.test(target);
    pieces.push(
      allowed ? (
        <AppText
          key={`${match.index}`}
          color={user ? colors.onPrimary : colors.primary}
          style={[s.messageText, { textDecorationLine: "underline" }]}
          onPress={() => router.push(target as never)}
        >
          {match[1]}
        </AppText>
      ) : (
        match[1]
      ),
    );
    cursor = match.index! + match[0].length;
  }
  pieces.push(safe.slice(cursor));
  return (
    <AppText selectable color={user ? colors.onPrimary : colors.text} style={s.messageText}>
      {pieces}
    </AppText>
  );
}
const useStyles = createThemedStyles((colors) => StyleSheet.create({
  grow: { flex: 1 },
  messageList: { flex: 1, minHeight: 0 },
  messages: { padding: 14, gap: 10, paddingBottom: 16, flexGrow: 1 },
  hero: { alignItems: "center", paddingTop: 26, paddingBottom: 18, gap: 12 },
  logo: {
    width: 84,
    height: 84,
    borderRadius: 28,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  messageText: { fontSize: 15, lineHeight: 22 },
  user: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 14,
    gap: 4,
    maxWidth: "88%",
    backgroundColor: colors.primaryFill,
    alignSelf: "flex-start",
    borderBottomStartRadius: 5,
  },
  assistant: {
    alignSelf: "stretch",
    gap: 6,
  },
  typing: { flexDirection: "row", gap: 8, alignItems: "center" },
  composer: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
    padding: 14,
    flexShrink: 0,
    gap: 9,
  },
  inputRow: { flexDirection: "row", gap: 10, alignItems: "flex-end" },
  send: {
    width: 50,
    height: 50,
    borderRadius: 17,
    backgroundColor: colors.primaryFill,
    alignItems: "center",
    justifyContent: "center",
  },
}));
