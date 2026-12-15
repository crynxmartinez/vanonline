import server from "./transport";
server.listen(5198, "127.0.0.1", () =>
  console.log("VanOnline PvP running on port 5198"),
);
