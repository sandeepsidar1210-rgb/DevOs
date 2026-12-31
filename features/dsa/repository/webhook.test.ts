import { createHmac, randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { receive } from "./webhook";
import { repositoryName } from "./github-app";
import { metadata } from "./automatic";

vi.mock("server-only", () => ({}));
vi.mock("./service", () => ({}));
const find = vi.hoisted(() => vi.fn());
const insert = vi.hoisted(() => vi.fn());
vi.mock("@/lib/server/db", () => ({ getDb: () => ({
  dsaRepository: { findFirst: find },
  $transaction: (fn: (tx: unknown) => unknown) => fn({
    $queryRaw: async () => [{ head: "old" }],
    dsaPush: { findFirst: async () => null, createMany: insert },
  }),
}) }));
const secret = randomUUID();
const repository = { full_name: repositoryName, private: true, owner: { id: 101 }, id: 88, default_branch: "main" };
const body = { ref: "refs/heads/main", after: "a".repeat(40), deleted: false, installation: { id: 3 }, repository };
function request(data: unknown, sig?: string, event = "push") {
  const raw = JSON.stringify(data);
  return new Request("https://example.org/api/v1/github/push", { method:"POST", body: raw, headers: {
    "content-type": "application/json", "x-github-delivery": randomUUID(), "x-github-event": event,
    "x-hub-signature-256": sig ?? "sha256="+createHmac("sha256",secret).update(raw).digest("hex"),
  } });
}
const schedule = vi.fn();
function setup() {
  vi.stubEnv("DSA_GITHUB_WEBHOOK_SECRET", secret).stubEnv("DSA_GITHUB_APP_ID","1")
    .stubEnv("DSA_GITHUB_REPOSITORY_ID","88").stubEnv("DSA_GITHUB_OWNER_ID","101").stubEnv("DSA_GITHUB_PRIVATE_KEY","fixture");
}
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });
describe("GitHub push ingress", () => {
  it("fails closed without a secret", async () => {
    vi.stubEnv("DSA_GITHUB_WEBHOOK_SECRET","");
    expect((await receive(request(body), schedule)).status).toBe(503);
  });
  it("rejects malformed signatures, forged bytes and huge bodies before DB access", async () => {
    setup();
    for (const sig of ["", "sha256=abc", "sha256="+"0".repeat(64)])
      expect((await receive(request(body,sig),schedule)).status).toBe(401);
    const r = request(body);
    r.headers.set("content-length","5000000");
    expect((await receive(r,schedule)).status).toBe(413);
    expect(find).not.toHaveBeenCalled();
  });
  it("ignores other events, branches and deletes", async () => {
    setup();
    for (const r of [request(body,undefined,"ping"),request({...body,ref:"refs/heads/dev"}),request({...body,deleted:true})])
      expect((await receive(r,schedule)).status).toBe(204);
    expect(find).not.toHaveBeenCalled();
  });
  it("rejects signed events for another repo, owner, installation or public repo", async () => {
    setup();
    for (const patch of [{id:90},{private:false},{owner:{id:1}},{full_name:"other/name"}])
      expect((await receive(request({...body,repository:{...repository,...patch}}),schedule)).status).toBeGreaterThanOrEqual(400);
    find.mockResolvedValueOnce(null);
    expect((await receive(request(body),schedule)).status).toBe(403);
    expect(insert).not.toHaveBeenCalled();
  });
  it("persists a minimal receipt before scheduling and checks the linked identity", async () => {
    setup();
    find.mockResolvedValueOnce({accountId:"linked",head:"old"});
    insert.mockResolvedValueOnce({count:1});
    const r = request({...body,commits:[{message:"private"}]});
    expect((await receive(r,schedule)).status).toBe(202);
    expect(find.mock.calls[0][0].where).toEqual({repositoryId:"88",installationId:"3",account:{providerId:"github",accountId:"101"}});
    const deliveryId = r.headers.get("x-github-delivery");
    expect(insert).toHaveBeenCalledWith({data:[{accountId:"linked",head:body.after,deliveryId}],skipDuplicates:true});
    expect(schedule).toHaveBeenCalledWith(deliveryId);
  });
  it("uses only explicit directory labels, keeping missing or conflicting levels unknown", () => {
    expect(metadata(["Easy/Hash_Table/TwoSum.cpp"])).toEqual({difficulty:"EASY",topics:["Hash Table"]});
    expect(metadata(["easyProblem.py"])).toEqual({difficulty:"UNKNOWN",topics:[]});
    expect(metadata(["Hard/a.py","Easy/a.cpp"]).difficulty).toBe("UNKNOWN");
  });
});
