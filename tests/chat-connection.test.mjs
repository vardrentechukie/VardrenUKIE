import test from "node:test";
import assert from "node:assert/strict";
import { connectionState } from "../src/domain/chat-connection.ts";
test("connection wording never claims more than is true", () => {
  assert.equal(connectionState({ online: true, live: true, queued: 0, failed: 0 }).tone, "ok");
  assert.match(connectionState({ online: false, live: true, queued: 2, failed: 1 }).label, /Offline. 3 waiting/);
  assert.equal(connectionState({ online: true, live: false, queued: 0, failed: 0 }).tone, "warning");
  assert.match(connectionState({ online: true, live: true, queued: 0, failed: 2 }).label, /2 not sent/);
});
