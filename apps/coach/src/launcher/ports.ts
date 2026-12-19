import net from "node:net";

/** A free TCP port on 127.0.0.1 picked by the OS (ephemeral range, so it differs per launch). */
export function freeLocalPort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      srv.close(() => {
        if (addr && typeof addr === "object") resolve(addr.port);
        else reject(new Error("could not read free port"));
      });
    });
  });
}
