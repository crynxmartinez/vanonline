import normal, { createTransport } from "./transport";
import { handle } from "./store";
import { privatePolicy } from "./ranked";

async function temporaryServer() {
  const { isolated } = await import("./isolated");
  const database = await isolated();
  console.log(
    "Isolated in-memory PostgreSQL. No external database will be used.",
  );
  const policy =
    process.env.VANONLINE_PRIVATE_RANKED === "1" ? privatePolicy : undefined;
  return createTransport((input) => handle(input, database, policy)).server;
}
const temporary = process.env.VANONLINE_ISOLATED === "1";
const server = temporary ? await temporaryServer() : normal;
const port = temporary ? Number(process.env.VANONLINE_TEST_PORT ?? 5198) : 5198;
server.listen(port, "127.0.0.1", () =>
  console.log("VanOnline PvP running on port " + port),
);
