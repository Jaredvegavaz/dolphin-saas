import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { proxy } from "@/proxy";

const ORIGIN = "https://dolphin.test";
const SESSION = "better-auth.session_token=abc.def";

function open(path: string, cookies: string[] = []) {
  const response = proxy(
    new NextRequest(`${ORIGIN}${path}`, { headers: { cookie: cookies.join("; ") } }),
  );
  const strip = (value: string | null) => value?.replace(ORIGIN, "") ?? null;
  return {
    redirect: strip(response.headers.get("location")),
    rewrite: strip(response.headers.get("x-middleware-rewrite")),
  };
}

describe("opening an address", () => {
  it("keeps each app's sign-in inside its own address", () => {
    expect(open("/app/menu").redirect).toBe("/app/entrar");
    expect(open("/pos").redirect).toBe("/pos/entrar");
    expect(open("/cocina").redirect).toBe("/cocina/entrar");
    expect(open("/reloj").redirect).toBe("/login");
  });

  it("asks for the PIN where the restaurant is known, and for the email otherwise", () => {
    expect(open("/pos/entrar").rewrite).toBe("/login");
    expect(open("/pos/entrar", ["dolphin-device=casa-marea"]).rewrite).toBe(
      "/acceso/casa-marea?puesto=caja",
    );
    expect(open("/app/entrar", ["dolphin-device=casa-marea"]).rewrite).toBe("/login");
  });

  it("does not ask twice to someone already signed in", () => {
    expect(open("/pos/entrar", [SESSION]).redirect).toBe("/pos");
    expect(open("/login", [SESSION]).redirect).toBe("/app");
    expect(open("/app/menu", [SESSION]).redirect).toBeNull();
  });

  it("opens shared equipment on what it is for", () => {
    const kitchen = "dolphin-device=casa-marea.cocina";
    expect(open("/", [kitchen]).redirect).toBe("/cocina");
    expect(open("/login", [kitchen, SESSION]).redirect).toBe("/cocina");
    expect(open("/login?expired=1", [kitchen, SESSION]).redirect).toBe("/cocina/entrar");
    expect(open("/", ["dolphin-device=casa-marea"]).redirect).toBeNull();
  });
});
