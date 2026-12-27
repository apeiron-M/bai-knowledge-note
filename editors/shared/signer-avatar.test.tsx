import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { SignerAvatar } from "./signer-avatar.js";

it("shows the person's picture, else the Powerhouse mark", () => {
  expect(renderToStaticMarkup(<SignerAvatar url="https://p/a" size="14px" />)).toContain('src="https://p/a"');
  expect(renderToStaticMarkup(<SignerAvatar url={undefined} size="14px" />)).toContain('src="data:image/png;base64,');
});
