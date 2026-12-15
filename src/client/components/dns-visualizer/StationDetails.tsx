import { X } from "lucide-react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { Ticket } from "@/client/components/Ticket";
import { Button } from "@/client/components/ui/button";
import { cn } from "@/client/lib/utils";
import { dnsOverHttpsServers } from "@/convert/dns-policy";
import type { StationInteraction } from "./useStationInteraction";
import {
  describeStation,
  resolverNames,
  settledDnsLabel,
  type StationId,
  type StationDetail,
} from "./dns-presentation";
import type { DnsScene } from "./dns-scene";
import type { RouteOutcome, Tone } from "./route-outcome";

interface Props {
  interaction: StationInteraction;
  scene: DnsScene;
  outcome: RouteOutcome;
  reducedMotion: boolean;
}

function stampTone(id: StationId, scene: DnsScene, outcome: RouteOutcome) {
  if (id === "dns" && scene.queries.length) {
    return settledDnsLabel(scene).tone;
  }
  if (id === "gate") {
    return scene.destination;
  }
  return id === scene.destination ? outcome.tone : undefined;
}

interface HeaderProps {
  detail: StationDetail;
  tone?: Tone;
  reducedMotion: boolean;
  onClose?: () => void;
}

function StationHeader({ detail, tone, reducedMotion, onClose }: HeaderProps) {
  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h3 className="text-xs font-semibold tracking-tight text-foreground sm:text-sm">{detail.title}</h3>
          <m.span
            key={detail.badge}
            data-tone={tone}
            initial={reducedMotion ? false : { scale: 1.32, rotate: -6, opacity: 0 }}
            animate={{ scale: 1, rotate: reducedMotion ? 0 : -1.2, opacity: 1 }}
            transition={{ type: "spring", duration: 0.26, bounce: 0.2, delay: 0.18 }}
            className="dns-ticket-stamp inline-flex rounded-md px-2 py-0.5 text-[11px] leading-none font-semibold tracking-wide"
          >
            {detail.badge}
          </m.span>
        </div>
        {onClose && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="关闭节点详情"
            className="-mt-1 -me-1.5 size-6 rounded-md text-muted-foreground"
            onClick={onClose}
          >
            <X className="size-3.5" aria-hidden="true" />
          </Button>
        )}
      </div>
      <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{detail.summary}</p>
    </>
  );
}

function DnsServerAddresses() {
  return (
    <details className="mt-2.5 border-t border-dashed border-border/70 pt-2 text-xs">
      <summary className="w-fit cursor-pointer rounded-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
        查看 DNS 服务器地址
      </summary>
      <dl className="mt-2 grid gap-2">
        {(["domestic", "international"] as const).map((resolver) => (
          <div key={resolver} className="min-w-0">
            <dt className="font-medium">{resolverNames[resolver]}</dt>
            <dd className="mt-1 font-mono text-[11px] text-muted-foreground wrap-anywhere">
              {dnsOverHttpsServers[resolver].map((address) => (
                <code key={address} className="block">
                  {address}
                </code>
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

export function StationDetails({ interaction, scene, outcome, reducedMotion }: Props) {
  const { active, pinned, dismiss, detailId, keepOpen, leave } = interaction;
  const detail = active && describeStation(active, scene, outcome);
  const hidden = { y: reducedMotion ? "0%" : "-104%", opacity: 0 };
  return (
    <AnimatePresence>
      {active && detail && (
        <m.div
          className="dns-ticket-chute pointer-events-none absolute inset-x-0 top-full z-30 pt-3.5 pb-6"
          onPointerEnter={keepOpen}
          onPointerLeave={leave}
          initial="closed"
          animate="open"
          exit="closed"
        >
          <m.div
            className="pointer-events-auto"
            variants={{
              closed: { ...hidden, transition: { duration: reducedMotion ? 0.12 : 0.22 } },
              open: {
                y: "0%",
                opacity: 1,
                transition: { duration: reducedMotion ? 0.14 : 0.36, ease: [0.16, 1, 0.3, 1] },
              },
            }}
          >
            <m.div
              key={`${active}-${scene.site.domain}-${scene.destination}`}
              initial={{ y: reducedMotion ? 0 : -8, opacity: 0.65 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ duration: 0.2 }}
            >
              <Ticket
                id={detailId}
                role="region"
                aria-label={`${detail.title} 详情`}
                header={
                  <StationHeader
                    detail={detail}
                    tone={stampTone(active, scene, outcome)}
                    reducedMotion={reducedMotion}
                    onClose={pinned ? dismiss : undefined}
                  />
                }
              >
                <dl className="grid gap-1.5 text-xs">
                  {detail.rows.map((row, index) => (
                    <m.div
                      key={row.label}
                      initial={reducedMotion ? false : { y: -4, opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      transition={{ duration: 0.18, delay: 0.08 + index * 0.035, ease: [0.16, 1, 0.3, 1] }}
                      className="grid gap-0.5 sm:grid-cols-[5.5rem_minmax(0,1fr)] sm:gap-2"
                    >
                      <dt className="text-muted-foreground">{row.label}</dt>
                      <dd className={cn("min-w-0 text-foreground wrap-anywhere", row.mono && "font-mono text-[11px]")}>
                        {row.value}
                      </dd>
                    </m.div>
                  ))}
                </dl>
                {detail.note && (
                  <p className="mt-2.5 border-t border-dashed border-border/70 pt-2 text-[11px] leading-relaxed text-muted-foreground">
                    {detail.note}
                  </p>
                )}
                {active === "dns" && <DnsServerAddresses />}
              </Ticket>
            </m.div>
          </m.div>
        </m.div>
      )}
    </AnimatePresence>
  );
}
