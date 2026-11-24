import type { Ref } from "react";
import { Compass } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import { cn } from "@/client/lib/utils";

interface HomePageHeadingProps {
  className?: string;
  onOpenGuide: () => void;
  guideButtonRef?: Ref<HTMLButtonElement>;
}

export function HomePageHeading({ className, onOpenGuide, guideButtonRef }: HomePageHeadingProps) {
  return (
    <div className={cn("grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2", className)}>
      <h1 className="col-start-1 row-start-1 text-[1.9rem] leading-tight font-bold tracking-tight sm:text-4xl">
        订阅配置
      </h1>
      <p className="col-span-2 col-start-1 row-start-2 text-sm leading-relaxed text-muted-foreground sm:col-span-1 sm:text-base">
        转换 Clash 订阅，优化分流规则、筛选节点，并按需调整 DNS 策略以保护查询隐私。
      </p>
      <Button
        ref={guideButtonRef}
        variant="outline"
        className="col-start-2 row-start-1 h-10 rounded-xl text-primary sm:row-span-2"
        onClick={onOpenGuide}
      >
        <Compass aria-hidden="true" />
        配置引导
      </Button>
    </div>
  );
}
