import normal, { createTransport } from "./transport";
import { handle } from "./store";

async function temporaryServer() {
  const { isolated } = await import("./isolated");
  const database = await isolated();
  console.log(
    "Isolated in-memory PostgreSQL. No external database will be used.",
  );
  return createTransport((input) => handle(input, database)).server;
}
const temporary = process.env.VANONLINE_ISOLATED === "1";
const server = temporary ? await temporaryServer() : normal;
const port = temporary ? Number(process.env.VANONLINE_TEST_PORT ?? 5198) : 5198;
server.listen(port, "127.0.0.1", () =>
  console.log("VanOnline PvP running on port " + port),
);
