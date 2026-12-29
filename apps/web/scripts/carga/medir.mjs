/** Simulates restaurants at their busiest hour against a running Dolphin. See LEEME.md. */
import http from "node:http";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

const [file, restaurantsArg = "5", intensityArg = "1", secondsArg = "40", pidsArg = ""] =
  process.argv.slice(2);
const PORT = Number(process.env.PORT ?? 3000);
const RESTAURANTS = Number(restaurantsArg);
/** 1 is half of 100 daily orders in four hours, per restaurant. */
const INTENSITY = Number(intensityArg);
const SECONDS = Number(secondsArg);
const WARM_UP_SECONDS = 12;
const ORDERS_PER_SECOND = ((RESTAURANTS * 12.5) / 3600) * INTENSITY;
const SAFETY_REFRESH_MS = 60_000;
const COALESCE_MS = 200;
const DISHES_PER_ORDER = 3;
/** The other tables keep an open bill, as in a full restaurant. */
const FREE_TABLES = 8;

const manifest = JSON.parse(readFileSync(".next/server/server-reference-manifest.json", "utf8"));
const actionIds = new Map(
  Object.entries(manifest.node).map(([id, action]) => [action.exportedName, id]),
);
const restaurants = JSON.parse(readFileSync(file, "utf8")).slice(0, RESTAURANTS);
const agent = new http.Agent({ keepAlive: true, maxSockets: Infinity });

let measuring = false;
let stopped = false;
const times = new Map();
const errors = new Map();
const streams = { open: 0, changes: 0 };

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function fail(name, reason) {
  const key = `${name}: ${String(reason).slice(0, 110)}`;
  errors.set(key, (errors.get(key) ?? 0) + 1);
}

function call(path, { method = "POST", headers = {}, body, cookie }) {
  return new Promise((resolve, reject) => {
    const request = http.request(
      { host: "127.0.0.1", port: PORT, path, method, agent, timeout: 30_000,
        headers: { ...headers, cookie, host: `localhost:${PORT}`, origin: `http://localhost:${PORT}` } },
      (response) => {
        const chunks = [];
        response.on("data", (chunk) => chunks.push(chunk));
        response.on("end", () =>
          resolve({ status: response.statusCode, text: Buffer.concat(chunks).toString("utf8") }));
        response.on("error", reject);
      },
    );
    request.on("timeout", () => request.destroy(new Error("30 s sin respuesta")));
    request.on("error", reject);
    request.end(body);
  });
}

async function timed(name, run) {
  const start = performance.now();
  const counts = measuring;
  try {
    return await run();
  } catch (error) {
    if (!stopped) fail(name, error.message);
    return null;
  } finally {
    if (counts && !stopped) {
      if (!times.has(name)) times.set(name, []);
      times.get(name).push(performance.now() - start);
    }
  }
}

/** Calls a server action the way the screen does and reads its answer. */
function action(label, name, page, cookie, input) {
  return timed(label, async () => {
    const { status, text } = await call(page, {
      cookie,
      headers: {
        accept: "text/x-component",
        "content-type": "text/plain;charset=UTF-8",
        "next-action": actionIds.get(name),
      },
      body: JSON.stringify(input === undefined ? [] : [input]),
    });
    const line = text.split("\n").find((part) => part.startsWith("1:"));
    const result = line ? JSON.parse(line.slice(2)) : null;
    if (status !== 200 || !result?.ok) throw new Error(result?.error ?? `HTTP ${status}`);
    return result.data ?? result;
  });
}

/** A screen: one open connection, plus its data after each notice and once a minute. */
function openScreen({ screen, cookie }, refresh) {
  const topic = screen === "caja" ? "print" : "orders";
  let timer = null;
  let running = false;
  let again = false;
  // Screens are opened at different moments, so their once-a-minute refresh is spread out.
  let last = 0;

  async function run() {
    timer = null;
    running = true;
    last = Date.now() - (last === 0 ? Math.random() * SAFETY_REFRESH_MS : 0);
    await refresh();
    running = false;
    if (again) {
      again = false;
      request();
    }
  }
  function request() {
    if (stopped) return;
    if (running) again = true;
    else timer ??= setTimeout(run, COALESCE_MS);
  }
  function connect() {
    if (stopped) return;
    const connection = http.get(
      { host: "127.0.0.1", port: PORT, path: `/api/realtime/events?topics=${topic}`,
        agent: false, headers: { cookie } },
      (response) => {
        if (response.statusCode !== 200) fail("conexión", `HTTP ${response.statusCode}`);
        streams.open += 1;
        response.setEncoding("utf8");
        response.on("data", (chunk) => {
          if (chunk.includes("event: change") && measuring) streams.changes += 1;
          if (chunk.includes("event:")) request();
        });
        response.on("close", () => {
          streams.open -= 1;
          setTimeout(connect, 5_000);
        });
      },
    );
    connection.on("error", (error) => {
      if (!stopped) fail("conexión", error.message);
    });
  }
  connect();
  setInterval(() => {
    if (last > 0 && Date.now() - last >= SAFETY_REFRESH_MS) request();
  }, 5_000).unref();
}

const pick = (list) => list[Math.floor(Math.random() * list.length)];

async function serveTable(restaurant, tableId) {
  const cashier = restaurant.screens.find(({ screen }) => screen === "caja").cookie;
  const cook = restaurant.screens.find(({ screen }) => screen === "cocina").cookie;
  const pos = (label, name, input) => action(label, name, "/pos", cashier, input);

  const opened = await pos("abrir cuenta", "openOrCreateOrderAction", {
    serviceType: "DINE_IN", tableId, guestCount: 2, clientUuid: randomUUID(),
  });
  if (!opened) return false;
  const orderId = opened.order.id;
  let order = opened.order;
  for (let dish = 0; dish < DISHES_PER_ORDER; dish += 1) {
    const added = await pos("agregar platillo", "addOrderItemAction", {
      orderId, menuItemId: pick(restaurant.dishIds), qty: 1, clientUuid: randomUUID(),
    });
    if (!added) return false;
    order = added.order;
    await sleep(300);
  }
  if (!(await pos("mandar a cocina", "sendKitchenDeltaAction", { orderId }))) return false;
  return async () => {
    await action("marcar listo", "kdsBumpReadyAction", "/cocina", cook, { orderId });
    await sleep(500);
    await pos("cobrar", "settleOrderAction", {
      orderId,
      payments: [{
        paymentMethodId: restaurant.cardMethodId, amountCents: order.totalCents,
        clientPaymentUuid: randomUUID(),
      }],
    });
  };
}

function usage() {
  if (!pidsArg) return null;
  const [web, postgres] = pidsArg.split(",");
  const rows = execFileSync("ps", ["-eo", "pid=,ppid=,rss="], { encoding: "utf8" })
    .trim().split("\n").map((row) => row.trim().split(/\s+/).map(Number));
  const ticks = (pid) => {
    try {
      const fields = readFileSync(`/proc/${pid}/stat`, "utf8").split(") ")[1].split(" ");
      return Number(fields[11]) + Number(fields[12]) + Number(fields[13]) + Number(fields[14]);
    } catch {
      return 0;
    }
  };
  const total = (root) =>
    rows.filter(([pid, parent]) => pid === root || parent === root)
      .reduce((sum, [pid]) => sum + ticks(pid), 0);
  const webRow = rows.find(([pid]) => pid === Number(web));
  return {
    web: total(Number(web)) / 100,
    postgres: total(Number(postgres)) / 100,
    webMb: Math.round((webRow?.[2] ?? 0) / 1024),
    connections: rows.filter(([, parent]) => parent === Number(postgres)).length,
  };
}

const percentile = (sorted, share) =>
  Math.round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 0);

/** Leaves the remaining tables with a bill in the kitchen. Run once before measuring. */
async function fillTables() {
  measuring = true;
  const start = performance.now();
  const pending = restaurants.flatMap((restaurant) =>
    restaurant.tableIds.slice(FREE_TABLES).map((tableId) => ({ restaurant, tableId })));
  const total = pending.length;
  await Promise.all(Array.from({ length: 24 }, async () => {
    for (let job = pending.pop(); job; job = pending.pop()) {
      await serveTable(job.restaurant, job.tableId);
    }
  }));
  const seconds = (performance.now() - start) / 1000;
  console.log(`${total} cuentas abiertas en ${seconds.toFixed(0)} s`,
    errors.size ? Object.fromEntries(errors) : "sin errores");
}

async function main() {
  for (const restaurant of restaurants) {
    for (const screen of restaurant.screens) {
      const refresh = {
        cocina: () => action("actualizar cocina", "pollKdsBoardAction", "/cocina", screen.cookie),
        mesero: () =>
          action("actualizar meseros", "fetchWaiterSnapshotAction", "/meseros", screen.cookie),
        caja: () =>
          timed("revisar tickets", async () => {
            const { status } = await call("/api/print/jobs/claim", {
              cookie: screen.cookie,
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ deviceId: "carga" }),
            });
            if (status !== 200) throw new Error(`HTTP ${status}`);
          }),
      }[screen.screen];
      openScreen(screen, refresh);
    }
    await sleep((WARM_UP_SECONDS * 700) / RESTAURANTS);
  }
  await sleep(WARM_UP_SECONDS * 300);

  const tasks = new Set();
  const track = (promise) => {
    tasks.add(promise);
    promise.finally(() => tasks.delete(promise));
  };
  let orders = 0;
  let next = 0;
  const before = usage();
  const start = performance.now();
  measuring = true;
  while (performance.now() - start < SECONDS * 1000) {
    const restaurant = restaurants[next % restaurants.length];
    const tableId = restaurant.tableIds[Math.floor(next / restaurants.length) % FREE_TABLES];
    next += 1;
    track((async () => {
      const finish = await serveTable(restaurant, tableId);
      if (!finish) return;
      await sleep(4_000);
      await finish();
      orders += 1;
    })());
    // Real orders do not arrive evenly spaced.
    const wait = Math.min(3, -Math.log(1 - Math.random()));
    await sleep((wait * 1000) / ORDERS_PER_SECOND);
  }
  const elapsed = (performance.now() - start) / 1000;
  const after = usage();
  measuring = false;
  await Promise.race([Promise.all(tasks), sleep(10_000)]);
  stopped = true;

  const all = [...times.values()].flat().sort((a, b) => a - b);
  console.log(`\n${RESTAURANTS} restaurantes × ${INTENSITY}: ${streams.open} pantallas, ` +
    `${next} cuentas en ${elapsed.toFixed(0)} s, ${(all.length / elapsed).toFixed(1)} peticiones/s, ` +
    `${streams.changes} avisos`);
  if (before && after) {
    const cpu = (key) => (((after[key] - before[key]) / elapsed) * 100).toFixed(0);
    console.log(`Procesador (100 = un núcleo): Dolphin ${cpu("web")}, base ${cpu("postgres")}. ` +
      `Memoria de Dolphin ${after.webMb} MB, ${after.connections} procesos de la base`);
  }
  console.table(Object.fromEntries(
    [["TODO", all], ...[...times].map(([name, list]) => [name, list.sort((a, b) => a - b)])].map(
      ([name, list]) => [name, { veces: list.length, mitad: percentile(list, 0.5),
        "95 de 100": percentile(list, 0.95), peor: percentile(list, 1) }])));
  console.log("Errores:", errors.size ? Object.fromEntries(errors) : "ninguno", `(${orders} cobradas)`);
  process.exit(0);
}

void (process.argv.includes("--llenar") ? fillTables() : main());
