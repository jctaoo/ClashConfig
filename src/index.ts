import { Hono } from "hono";
import { routePath } from "hono/route";
import { convertSub, getOrFetchSubContent, getSubContent, TokenNotFoundError, JSONParseError } from "./sub";
import { checkUserAgent } from "./client";
import { DNSPolicySchema } from "./convert/dns";
import z from "zod";
import { validator } from "hono/validator";
import { timing } from "hono/timing";
import { parseLandingParams, LandingProxyConfigError } from "./landingProxies";

const app = new Hono();

// 订阅 URL 中含有凭据，访问日志只记录路由模板。
app.use(timing());
app.use(async (c, next) => {
  await next();
  console.log(c.req.method, routePath(c), c.res.status);
});

const SubQuerySchema = z.object({
  sub: z.string().min(1, "sub is required"),
  convert: z
    .enum(["true", "false"])
    .default("true")
    .transform((val) => val === "true"),
  nameserver: DNSPolicySchema.shape.nameserver,
  rules: DNSPolicySchema.shape.rules,
  quic: z
    .enum(["true", "false"])
    .default("true")
    .transform((val) => val === "true"),
  level: z.enum(["debug", "info", "warning", "error", "silent"]).default("warning"),

  regions: z
    .string("regions code divided by comma")
    .transform((val) => val.split(","))
    .optional(),
  rate: z.coerce.number().int().positive().optional(),
  filter: z.string().optional(),
});

/**
 * Basic clash config converter
 */
app.get(
  "/sub",
  validator("query", (value, c) => {
    if (value.landingProxies !== undefined) {
      return c.text("Unsupported landingProxies parameter. Regenerate the link using one landing per proxy.", 400);
    }
    const result = SubQuerySchema.safeParse(value);
    if (!result.success) {
      return c.text(result.error.message, 400);
    }
    return result.data;
  }),
  async (c) => {
    const params = c.req.valid("query");

    // Support X-Preview-UA for preview in browser
    const userAgent = c.req.header("X-Preview-UA") || c.req.header("User-Agent");

    const [clientType, clientPlatform] = checkUserAgent(userAgent ?? "");

    if (!clientType) {
      console.log("Blocked request with User-Agent:", userAgent);
      c.status(400);
      return c.text("Not supported, must request inside clash app");
    }

    const subUrl = atob(params.sub);

    try {
      const { city, country } = c.req.raw.cf ?? {};
      const landingProxies = params.convert ? parseLandingParams(c.req.queries("landing") ?? []) : [];
      console.log(`Retrieving subscription content from ${city}, ${country}`, { userAgent });
      const [yamlContent, subHeaders] = await getSubContent(subUrl, userAgent!);

      let contentFinal = yamlContent;

      if (params.convert) {
        const dnsPolicy = DNSPolicySchema.parse({ nameserver: params.nameserver, rules: params.rules });

        contentFinal = await convertSub(yamlContent, subHeaders.fileName ?? "Clash-Config-Sub", {
          clientType,
          clientPlatform,
          dnsPolicy,
          disableQuic: params.quic,
          logLevel: params.level,
          landingProxies,
          filter: {
            label: "custom-filter",
            maxBillingRate: params.rate,
            regions: params.regions,
            excludeRegex: params.filter,
          },
        });
      } else {
        // 不进行配置优化，但是会转化为客户端配置
        // TODO: Support this in future version
      }

      return c.text(contentFinal, 200, {
        ...subHeaders.rawHeaders,
        "Content-Type": "text/yaml; charset=utf-8",
      });
    } catch (error) {
      if (error instanceof LandingProxyConfigError) {
        return c.text(error.message, 400);
      }
      if (error instanceof DOMException && error.name === "AbortError") {
        console.log(`Upstream Abort: ${error.message}`);
        const msg = `Upstream error: ${error.message}`;
        return c.text(msg, 502);
      }
      if (error instanceof Error) {
        console.log(`Upstream Error: ${error.message}`);
        c.status(500);
        return c.text(`Internal server error: ${error.message}`);
      }

      console.log(`Unknown Error: ${error}`);
      c.status(500);
      return c.text(`Internal server error`);
    }
  },
);

app.get(":token", async (c) => {
  const token = c.req.param("token");
  // Support X-Preview-UA for preview in browser
  const userAgent = c.req.header("X-Preview-UA") || c.req.header("User-Agent");
  const [clientType, clientPlatform] = checkUserAgent(userAgent ?? "");

  if (!clientType) {
    console.log("Blocked request with User-Agent:", userAgent);
    c.status(400);
    return c.text("Not supported, must request inside clash app");
  }

  try {
    const { city, country } = c.req.raw.cf ?? {};
    console.log(`Retrieving subscription content from ${city}, ${country}`, { userAgent });
    const { content, headers, subInfo } = await getOrFetchSubContent(token, userAgent!);

    const dnsPolicy = DNSPolicySchema.parse(subInfo.dnsPolicy ?? {});
    const logLevel = subInfo.logLevel ?? "warning";

    const contentFinal = await convertSub(content, subInfo.label, {
      clientType,
      clientPlatform,
      filter: subInfo.filter,
      dnsPolicy,
      disableQuic: subInfo.disableQuic ?? true,
      logLevel,
      landingProxies: subInfo.landingProxies,
    });

    // Use subInfo.label as the filename in Content-Disposition header
    const contentDisposition = `attachment; filename*=UTF-8''${subInfo.label}`;

    return c.text(contentFinal, 200, {
      ...headers.rawHeaders,
      "Content-Disposition": contentDisposition,
      "Content-Type": "text/yaml; charset=utf-8",
    });
  } catch (error) {
    // Token 或配置错误由调用方修正。
    if (
      error instanceof TokenNotFoundError ||
      error instanceof JSONParseError ||
      error instanceof LandingProxyConfigError
    ) {
      console.log(`Bad request: ${error.message}`);
      c.status(400);
      return c.text(error.message);
    }

    // Handle abort error
    if (error instanceof DOMException && error.name === "AbortError") {
      console.log(`Upstream Abort: ${error.message}`);
      const msg = `Upstream error: ${error.message}`;
      return c.text(msg, 502);
    }

    // Other errors return 500
    if (error instanceof Error) {
      console.log(`Upstream Error: ${error.message}`);
      c.status(500);
      return c.text(`Internal server error: ${error.message}`);
    }

    console.log(`Unknown Error: ${error}`);
    c.status(500);
    return c.text(`Internal server error`);
  }
});

export default {
  fetch: app.fetch,
};
