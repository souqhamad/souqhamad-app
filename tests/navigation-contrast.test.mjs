import test from "node:test";
import assert from "node:assert/strict";
import { darkColors, lightColors } from "../src/ui/theme.ts";

function luminance(hex) {
  const values = hex.slice(1).match(/../g).map(channel => {
    const value = parseInt(channel, 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722;
}

function contrast(first, second) {
  const values = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

for (const [name, colors] of Object.entries({ light: lightColors, dark: darkColors })) {
  test(`${name} navigation has an opaque surface and readable controls`, () => {
    assert.match(colors.navigationSurface, /^#[0-9a-f]{6}$/i);
    assert.match(colors.background, /^#[0-9a-f]{6}$/i);
    assert.ok(contrast(colors.navigationForeground, colors.navigationSurface) >= 4.5, "navigation label");
    assert.ok(contrast(colors.primary, colors.primarySoft) >= 3, "selected circular glyph");
    assert.ok(contrast(colors.onPrimary, colors.primaryFill) >= 4.5, "Home glyph");
  });
}
