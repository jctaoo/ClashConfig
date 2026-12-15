import { useLayoutEffect, useRef, useState, type Ref } from "react";
import { ArrowDownToLine, X } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/client/components/ui/drawer";
import { DownloadMenu } from "./DownloadMenu";
import { SubscriptionImportPanel } from "./SubscriptionImportPanel";
import { SubscriptionInputPanel } from "./SubscriptionInputPanel";

export function SubscriptionImport({ inputRef }: { inputRef?: Ref<HTMLInputElement> }) {
  const sidebarRef = useRef<HTMLElement>(null);
  const [showSidebar, setShowSidebar] = useState(false);

  useLayoutEffect(() => {
    const sidebar = sidebarRef.current;
    if (!sidebar) {
      return;
    }

    // 侧栏由 lg 控制。切换到侧栏时卸载抽屉，释放焦点和页面滚动锁。
    const updateSidebarVisibility = () => setShowSidebar(sidebar.getClientRects().length > 0);
    updateSidebarVisibility();

    const observer = new ResizeObserver(updateSidebarVisibility);
    observer.observe(sidebar);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <SubscriptionInputPanel
        inputRef={inputRef}
        importAction={showSidebar ? undefined : <SubscriptionImportDrawer />}
      />
      <section
        ref={sidebarRef}
        aria-labelledby="subscription-import-title"
        className="sticky top-21 col-start-2 row-span-2 row-start-2 hidden min-w-0 lg:block"
      >
        <div className="-mt-1.5 mb-0.5 flex items-center justify-between">
          <h2 id="subscription-import-title" className="text-sm leading-5 font-bold text-muted-foreground">
            导入订阅
          </h2>
          {showSidebar && <DownloadMenu />}
        </div>
        {showSidebar && <SubscriptionImportPanel layout="sidebar" />}
      </section>
    </>
  );
}

function SubscriptionImportDrawer() {
  return (
    <Drawer autoFocus>
      <DrawerTrigger asChild>
        <Button type="button" className="h-11 w-full self-start rounded-lg md:w-auto lg:hidden">
          <ArrowDownToLine aria-hidden="true" />
          导入订阅
        </Button>
      </DrawerTrigger>
      <DrawerContent className="bg-card text-card-foreground data-[vaul-drawer-direction=bottom]:max-h-[calc(100dvh-1rem)] data-[vaul-drawer-direction=bottom]:rounded-t-2xl">
        <DrawerHeader className="shrink-0 flex-row items-center justify-between px-5 pt-1 pb-2">
          <DrawerTitle className="mr-auto text-lg">导入订阅</DrawerTitle>
          <DownloadMenu />
          <DrawerDescription className="sr-only">复制订阅链接、扫码导入或预览客户端配置。</DrawerDescription>
          <DrawerClose asChild>
            <Button type="button" variant="ghost" size="icon" className="size-11" aria-label="关闭导入订阅">
              <X aria-hidden="true" />
            </Button>
          </DrawerClose>
        </DrawerHeader>
        <div className="min-h-0 overflow-y-auto overscroll-contain px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <SubscriptionImportPanel layout="drawer" />
        </div>
      </DrawerContent>
    </Drawer>
  );
}
