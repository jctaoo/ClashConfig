import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/client/components/ui/select";
import { useConfigStore } from "@/client/stores/config-store";
import { REGIONS } from "@/convert/regions";
import { LandingProxiesSchema, type LandingProxy } from "@/landingProxies";
import { ConfigSwitch } from "./ConfigSwitch";

const flags = import.meta.glob<string>("./flags/*.svg", { eager: true, import: "default" });

function RegionFlag({ regionId }: { regionId: string }) {
  const flagId = regionId === "tw" ? "cn" : regionId;
  const src = flags[`./flags/${flagId}.svg`];

  if (!src) {
    return null;
  }

  return <img src={src} alt="" width={20} height={15} className="shrink-0 rounded-[2px] ring-1 ring-border" />;
}

export function LandingSettingsPanel({ disabled }: { disabled: boolean }) {
  const landings = useConfigStore((state) => state.formValues.landingProxies);
  const updateFormValues = useConfigStore((state) => state.updateFormValues);
  const validation = LandingProxiesSchema.safeParse(landings);

  function addLanding() {
    const entry: LandingProxy = {
      name: "",
      viaRegion: "hk",
      proxy: { type: "socks5", server: "", port: 1080 },
    };
    updateFormValues({ landingProxies: [...landings, entry] });
  }

  return (
    <div className="grid min-w-0 gap-4 border-t border-border pt-4">
      <div className="workspace-setting-item flex-wrap">
        <div className="min-w-0 flex-1 basis-56 space-y-1">
          <h3 className="text-sm font-medium">SOCKS5 落地代理</h3>
          <p className="text-sm leading-relaxed text-muted-foreground">
            相同落地地区会自动归组。请保留前置地区的机场节点。
          </p>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={addLanding}>
          <Plus aria-hidden="true" />
          添加落地
        </Button>
      </div>
      {landings.length > 0 && (
        <p className="text-sm text-[color:var(--warning)]">
          账号和密码会写入订阅链接，可能留在访问日志中。请仅使用可信服务。
        </p>
      )}
      {landings.map((entry, index) => (
        <LandingEditor
          key={index}
          entry={entry}
          index={index}
          disabled={disabled}
          onChange={(next) =>
            updateFormValues({ landingProxies: landings.map((item, i) => (i === index ? next : item)) })
          }
          onRemove={() => updateFormValues({ landingProxies: landings.filter((_, i) => i !== index) })}
        />
      ))}
      {!disabled && !validation.success && (
        <p role="status" className="text-sm text-[color:var(--warning)]">
          {validation.error.issues.some((issue) => issue.path.length === 0)
            ? "落地名称不能重复。"
            : "请填写落地名称、服务器和 1–65535 之间的整数端口。"}
        </p>
      )}
    </div>
  );
}

interface LandingEditorProps {
  entry: LandingProxy;
  index: number;
  disabled: boolean;
  onChange: (entry: LandingProxy) => void;
  onRemove: () => void;
}

function LandingEditor({ entry, index, disabled, onChange, onRemove }: LandingEditorProps) {
  const id = `landing-${index}`;
  const { proxy } = entry;
  const regionOptions = REGIONS.map((region) => (
    <SelectItem key={region.id} value={region.id}>
      <RegionFlag regionId={region.id} />
      {region.name}
    </SelectItem>
  ));

  function updateProxy(changes: Partial<LandingProxy["proxy"]>) {
    onChange({ ...entry, proxy: { ...proxy, ...changes } });
  }

  return (
    <fieldset className="grid min-w-0 gap-3 border-t pt-3 @min-[28rem]:grid-cols-2">
      <div className="col-span-full flex items-center justify-between">
        <span className="text-sm font-medium">落地 {index + 1}</span>
        <Button type="button" variant="ghost" size="sm" aria-label={`移除落地 ${index + 1}`} onClick={onRemove}>
          <Trash2 aria-hidden="true" />
          移除
        </Button>
      </div>
      <div className="col-span-full grid gap-2">
        <Label htmlFor={id + "-name"}>落地名称</Label>
        <Input
          id={id + "-name"}
          variant="filled"
          placeholder="例如 新加坡落地1"
          value={entry.name}
          onChange={(event) => onChange({ ...entry, name: event.target.value })}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={id + "-destination"}>落地地区</Label>
        <Select
          disabled={disabled}
          value={entry.region ?? "standalone"}
          onValueChange={(region) => onChange({ ...entry, region: region === "standalone" ? undefined : region })}
        >
          <SelectTrigger id={id + "-destination"} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="standalone">独立成组</SelectItem>
            {regionOptions}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-2">
        <Label htmlFor={id + "-region"}>前置地区</Label>
        <Select
          disabled={disabled}
          value={entry.viaRegion}
          onValueChange={(viaRegion) => onChange({ ...entry, viaRegion })}
        >
          <SelectTrigger id={id + "-region"} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>{regionOptions}</SelectContent>
        </Select>
      </div>
      <div className="grid gap-2">
        <Label htmlFor={id + "-server"}>服务器</Label>
        <Input
          id={id + "-server"}
          variant="filled"
          placeholder="域名或 IP 地址"
          value={proxy.server}
          onChange={(event) => updateProxy({ server: event.target.value })}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={id + "-port"}>端口</Label>
        <Input
          id={id + "-port"}
          variant="filled"
          type="number"
          min={1}
          max={65535}
          value={proxy.port || ""}
          onChange={(event) => updateProxy({ port: Number(event.target.value) })}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={id + "-username"}>用户名（可选）</Label>
        <Input
          id={id + "-username"}
          variant="filled"
          autoComplete="off"
          value={proxy.username ?? ""}
          onChange={(event) => updateProxy({ username: event.target.value || undefined })}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={id + "-password"}>密码（可选）</Label>
        <Input
          id={id + "-password"}
          variant="filled"
          type="password"
          autoComplete="new-password"
          value={proxy.password ?? ""}
          onChange={(event) => updateProxy({ password: event.target.value || undefined })}
        />
      </div>
      <div className="col-span-full flex items-center justify-between gap-3">
        <Label htmlFor={id + "-udp"}>启用 UDP 转发</Label>
        <ConfigSwitch
          id={id + "-udp"}
          disabled={disabled}
          checked={proxy.udp ?? false}
          onChange={(udp) => updateProxy({ udp })}
        />
      </div>
    </fieldset>
  );
}
