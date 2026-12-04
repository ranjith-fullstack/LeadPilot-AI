const { isPrivateIp, fetchHtml } = require("../modules/discovery/lib/safeFetch");

describe("discovery safe fetch", () => {
  it("blocks private, loopback, link-local and reserved addresses", () => {
    const blocked = [
      "127.0.0.1",
      "127.10.0.5",
      "0.0.0.0",
      "10.1.2.3",
      "172.16.0.1",
      "172.31.255.255",
      "192.168.1.1",
      "169.254.169.254",
      "100.64.0.1",
      "192.0.2.10",
      "198.18.0.1",
      "198.51.100.7",
      "203.0.113.9",
      "224.0.0.1",
      "255.255.255.255",
      "::1",
      "::",
      "fe80::1",
      "fc00::1",
      "fd12:3456::1",
      "ff02::1",
      "::ffff:127.0.0.1",
      "::ffff:7f00:1",
      "2002:7f00:1::1",
      "fec0::1",
    ];
    for (const ip of blocked) {
      expect(isPrivateIp(ip), `${ip} should be blocked`).toBe(true);
    }
  });

  it("allows public addresses", () => {
    for (const ip of ["8.8.8.8", "1.1.1.1", "93.184.216.34", "2606:4700:4700::1111"]) {
      expect(isPrivateIp(ip), `${ip} should be allowed`).toBe(false);
    }
  });

  it("rejects loopback, metadata and IPv6 loopback URLs before connecting", async () => {
    await expect(fetchHtml("http://127.0.0.1:4000/api/v1/health")).rejects.toMatchObject({ code: "BLOCKED_ADDRESS" });
    await expect(fetchHtml("http://localhost:4000/api/v1/health")).rejects.toMatchObject({ code: "BLOCKED_ADDRESS" });
    await expect(fetchHtml("http://169.254.169.254/latest/meta-data/")).rejects.toMatchObject({ code: "BLOCKED_ADDRESS" });
    await expect(fetchHtml("http://[::1]/")).rejects.toMatchObject({ code: "BLOCKED_ADDRESS" });
  });

  it("rejects unsupported protocols and embedded credentials", async () => {
    await expect(fetchHtml("file:///etc/passwd")).rejects.toMatchObject({ code: "INVALID_PROTOCOL" });
    await expect(fetchHtml("http://user:pass@example.com/")).rejects.toMatchObject({ code: "INVALID_URL" });
  });
});
