import { createApiServer } from "./server.js";

const port = Number(process.env.PORT ?? 8787);
createApiServer().listen(port, () => {
  console.log(`chartedlife-api listening on :${port}`);
});
