import {
  RiArrowDownSLine,
  RiArrowUpSLine,
  RiAddCircleLine,
  RiCodeBoxLine,
  RiDatabase2Line,
  RiLogoutBoxRLine,
  RiPlugLine,
  RiSearchLine,
  RiShare2Line,
  RiTableLine,
} from "@remixicon/react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { useEffect, useMemo, useRef, useState } from "react";

import type { ConnectionProfile } from "@/shared/types/models";

import { cn } from "@/lib/utils";

import {
  filterCommandBarItems,
  moveSelection,
  type CommandBarItem,
  type CommandBarMode,
} from "./command-bar-utils";

gsap.registerPlugin(useGSAP);

type CommandBarGroup = "connections" | "databases" | "tables" | "commands" | "tabs";

type CommandBarProps = {
  mode: CommandBarMode;
  items: readonly CommandBarItem[];
  initialIndex?: number;
  selectedId?: string;
  isLoading?: boolean;
  onClose: () => void;
  onSelect: (item: CommandBarItem) => void;
  onConnectionSelect?: (profile: ConnectionProfile) => void | Promise<void>;
  cycleRequest?: { sequence: number; direction: -1 | 1 };
  onHighlightChange?: (item: CommandBarItem | undefined) => void;
  groups?: readonly CommandBarGroup[];
  inline?: boolean;
};

export function CommandBar({
  mode,
  items,
  initialIndex = 0,
  selectedId,
  isLoading = false,
  onClose,
  onSelect,
  onConnectionSelect,
  cycleRequest,
  onHighlightChange,
  groups,
  inline = false,
}: CommandBarProps) {
  const [query, setQuery] = useState("");
  const [localSelectedIndex, setSelectedIndex] = useState(initialIndex);
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const switcherRef = useRef<HTMLElement>(null);
  const isClosingRef = useRef(false);
  const onCloseRef = useRef(onClose);
  const closeAnimationRef = useRef<((afterClose?: () => void) => void) | null>(null);
  onCloseRef.current = onClose;
  const filteredItems = useMemo(() => filterCommandBarItems(items, query), [items, query]);
  const selectedIndex =
    selectedId === undefined
      ? localSelectedIndex
      : filteredItems.findIndex((item) => item.id === selectedId);
  const selectedItem = filteredItems[selectedIndex];
  const highlightItem = (index: number) => {
    if (selectedId === undefined) setSelectedIndex(index);
    else onHighlightChange?.(filteredItems[index]);
  };
  const moveHighlight = (direction: -1 | 1) => {
    if (selectedId === undefined) {
      setSelectedIndex((index) => moveSelection(index, filteredItems.length, direction));
    } else {
      highlightItem(moveSelection(selectedIndex, filteredItems.length, direction));
    }
  };
  const isSwitcher = mode === "tab-switcher";
  const visibleGroups = groups ?? (isSwitcher ? ["tabs"] : inferGroups(items));
  const groupedItems = visibleGroups.map((group) => ({
    group,
    items: filteredItems.filter((item) => itemGroup(item) === group),
  }));

  useEffect(() => {
    if (isSwitcher) {
      switcherRef.current?.focus();
    } else {
      inputRef.current?.focus();
    }
  }, [isSwitcher]);

  useGSAP(
    (_, contextSafe) => {
      const finishClose = (afterClose?: () => void) => {
        onCloseRef.current();
        afterClose?.();
      };
      const prefersReducedMotion = window.matchMedia?.(
        "(prefers-reduced-motion: reduce)",
      ).matches;

      if (isSwitcher || prefersReducedMotion) {
        closeAnimationRef.current = (afterClose) => finishClose(afterClose);
        return () => {
          closeAnimationRef.current = null;
        };
      }

      const timeline = gsap.timeline();
      timeline.fromTo(
        containerRef.current,
        { opacity: 0 },
        { opacity: 1, duration: 0.5, ease: "power2.out" },
      );
      timeline.fromTo(
        switcherRef.current,
        { opacity: 0, y: 12, scale: 0.96 },
        { opacity: 1, y: 0, scale: 1, duration: 0.5, ease: "power2.out" },
        0,
      );

      const closeAnimation = (afterClose?: () => void) => {
        if (isClosingRef.current) return;
        isClosingRef.current = true;
        gsap
          .timeline({ onComplete: () => finishClose(afterClose) })
          .to(switcherRef.current, {
            opacity: 0,
            y: 8,
            scale: 0.97,
            duration: 0.45,
            ease: "power2.in",
          })
          .to(containerRef.current, { opacity: 0, duration: 0.45, ease: "power2.in" }, 0);
      };
      closeAnimationRef.current = contextSafe
        ? contextSafe(closeAnimation)
        : closeAnimation;

      return () => {
        closeAnimationRef.current = null;
      };
    },
    { scope: containerRef, dependencies: [isSwitcher], revertOnUpdate: true },
  );

  useEffect(() => {
    if (!inline) return;

    const closeOnOutsideClick = (event: MouseEvent) => {
      if (event.target instanceof Node && !switcherRef.current?.contains(event.target)) {
        closeAnimationRef.current?.();
      }
    };

    document.addEventListener("click", closeOnOutsideClick);
    return () => document.removeEventListener("click", closeOnOutsideClick);
  }, [inline]);

  useEffect(() => {
    setSelectedIndex((index) =>
      filteredItems.length === 0 ? -1 : Math.min(index, filteredItems.length - 1),
    );
  }, [filteredItems.length]);

  useEffect(() => {
    if (cycleRequest && selectedId === undefined) {
      setSelectedIndex((index) =>
        moveSelection(index, filteredItems.length, cycleRequest.direction),
      );
    }
  }, [cycleRequest, filteredItems.length, selectedId]);

  useEffect(() => {
    const selectedElement =
      switcherRef.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    selectedElement?.scrollIntoView?.({ block: "nearest" });
  }, [selectedIndex, filteredItems.length]);

  useEffect(() => {
    if (selectedId === undefined) onHighlightChange?.(selectedItem);
  }, [onHighlightChange, selectedItem, selectedId]);

  const selectItem = (item: CommandBarItem | undefined) => {
    if (!item || isLoading) {
      return;
    }
    closeAnimationRef.current?.(() => {
      if (item.kind === "connection" && onConnectionSelect) {
        onConnectionSelect(item.connection);
        return;
      }
      onSelect(item);
    });
  };

  const selectCurrent = () => selectItem(selectedItem);

  return (
    <div
      ref={containerRef}
      className={cn(
        inline
          ? "absolute left-1/2 top-2 z-50 w-[min(42rem,calc(100%-2rem))] -translate-x-1/2"
          : "fixed inset-0 z-50 flex items-start justify-center bg-black/35 px-4 pt-[12vh] backdrop-blur-[2px]",
      )}
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          closeAnimationRef.current?.();
        }
      }}
    >
      <section
        ref={switcherRef}
        aria-label={isSwitcher ? "Open tabs" : "Command palette"}
        aria-modal={inline ? undefined : "true"}
        className={cn(
          "w-full overflow-hidden rounded-lg border border-border/80 bg-popover text-popover-foreground shadow-2xl",
          isSwitcher ? "max-w-md" : "max-w-2xl",
        )}
        role="dialog"
        tabIndex={isSwitcher ? -1 : undefined}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === "Escape") {
            event.preventDefault();
            closeAnimationRef.current?.();
            return;
          }
          if (event.key === "ArrowDown") {
            event.preventDefault();
            moveHighlight(1);
            return;
          }
          if (event.key === "ArrowUp") {
            event.preventDefault();
            moveHighlight(-1);
            return;
          }
          if (event.key === "Enter") {
            event.preventDefault();
            selectCurrent();
          }
        }}
      >
        {!isSwitcher ? (
          <div className="flex items-center gap-3 border-b border-border/70 px-4 py-3">
            <RiSearchLine className="size-4 shrink-0 text-primary" />
            <input
              ref={inputRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label="Search commands"
              className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
              placeholder={
                mode === "commands"
                  ? "Search commands..."
                  : "Search databases, tables, and connections..."
              }
            />
            <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
              {mode === "commands" ? "Ctrl Shift P" : "Ctrl P"}
            </kbd>
          </div>
        ) : null}
        <div
          className={cn(
            "command-bar-scroll overflow-y-auto",
            isSwitcher ? "max-h-[min(35vh,18rem)] p-1" : "max-h-[min(55vh,30rem)] p-2",
          )}
        >
          {isLoading ? (
            <p className="px-3 py-8 text-center text-sm text-muted-foreground">Loading...</p>
          ) : null}
          {!isLoading && filteredItems.length === 0 && query.trim() ? (
            <p className="px-3 py-8 text-center text-sm text-muted-foreground">
              No matching items.
            </p>
          ) : null}
          {!isLoading && isSwitcher && filteredItems.length > 0 ? (
            <ul aria-label="Open tabs" className="space-y-0.5">
              {filteredItems.map((item, index) =>
                renderItem(item, index, selectedIndex, true, highlightItem, selectItem),
              )}
            </ul>
          ) : null}
          {!isLoading && isSwitcher && filteredItems.length === 0 ? (
            <p className="px-2 py-3 text-center text-xs text-muted-foreground">No open tabs</p>
          ) : null}
          {!isLoading && !isSwitcher && !query.trim() ? (
            <div className="space-y-3" aria-label="Command results">
              {groupedItems.map(({ group, items: groupItems }) => (
                <section key={group} aria-labelledby={`command-group-${group}`}>
                  <h3
                    id={`command-group-${group}`}
                    className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground"
                  >
                    {groupLabel(group)}
                  </h3>
                  {groupItems.length > 0 ? (
                    <ul className="space-y-1">
                      {groupItems.map((item) =>
                        renderItem(
                          item,
                          filteredItems.indexOf(item),
                          selectedIndex,
                          isSwitcher,
                          highlightItem,
                          selectItem,
                        ),
                      )}
                    </ul>
                  ) : (
                    <p className="px-3 py-2 text-xs text-muted-foreground">
                      {emptyGroupMessage(group)}
                    </p>
                  )}
                </section>
              ))}
            </div>
          ) : null}
          {!isLoading && !isSwitcher && query.trim() && filteredItems.length > 0 ? (
            <ul aria-label="Command results" className="space-y-1">
              {filteredItems.map((item, index) =>
                renderItem(item, index, selectedIndex, isSwitcher, highlightItem, selectItem),
              )}
            </ul>
          ) : null}
        </div>
        {!isSwitcher ? (
          <footer
            className={cn(
              "flex items-center gap-3 border-t border-border/70 text-[10px] text-muted-foreground",
              isSwitcher ? "px-3 py-1.5" : "px-4 py-2",
            )}
          >
            <span>
              <RiArrowDownSLine className="inline size-3" />
              <RiArrowUpSLine className="inline size-3" /> navigate
            </span>
            <span>Enter select</span>
            <span>Esc close</span>
            {isSwitcher ? <span className="ml-auto">Release Ctrl to switch</span> : null}
          </footer>
        ) : null}
      </section>
    </div>
  );
}

function renderItem(
  item: CommandBarItem,
  index: number,
  selectedIndex: number,
  isSwitcher: boolean,
  setSelectedIndex: (index: number) => void,
  selectItem: (item: CommandBarItem) => void,
) {
  return (
    <li key={item.id}>
      <button
        type="button"
        className={cn(
          "flex w-full items-center rounded-md text-left transition-colors",
          isSwitcher ? "gap-2 px-2 py-1.5 text-xs" : "gap-3 px-3 py-2 text-sm",
          index === selectedIndex ? "bg-accent text-accent-foreground" : "hover:bg-muted/70",
        )}
        aria-selected={index === selectedIndex}
        onMouseEnter={() => setSelectedIndex(index)}
        onClick={() => selectItem(item)}
      >
        <span
          aria-hidden="true"
          className="flex size-8 shrink-0 items-center justify-center rounded-md border border-primary/20 bg-primary/10 text-primary shadow-[inset_0_1px_0_rgb(255_255_255/0.08)]"
          data-icon-kind={item.kind === "command" ? item.command : item.kind}
        >
          <ItemIcon item={item} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{item.label}</span>
          <span className="block truncate text-xs text-muted-foreground">{item.detail}</span>
        </span>
        {item.kind === "connection" && item.isActive ? (
          <span className="text-[10px] font-semibold uppercase tracking-wider text-primary">
            Active
          </span>
        ) : null}
        {item.kind === "database" && item.isActive ? (
          <span className="text-[10px] font-semibold uppercase tracking-wider text-primary">
            Current
          </span>
        ) : null}
        {isSwitcher && index === selectedIndex ? (
          <span className="text-[10px] text-muted-foreground">Enter</span>
        ) : null}
      </button>
    </li>
  );
}

function itemGroup(item: CommandBarItem): CommandBarGroup {
  return item.kind === "connection"
    ? "connections"
    : item.kind === "database"
      ? "databases"
      : item.kind === "table"
        ? "tables"
        : item.kind === "command"
          ? "commands"
          : "tabs";
}

function inferGroups(items: readonly CommandBarItem[]): CommandBarGroup[] {
  return [...new Set(items.map(itemGroup))];
}

function groupLabel(group: CommandBarGroup): string {
  return group === "connections"
    ? "Connections"
    : group === "databases"
      ? "Databases"
      : group === "tables"
        ? "Tables"
        : group === "commands"
          ? "Commands"
          : "Open tabs";
}

function emptyGroupMessage(group: CommandBarGroup): string {
  return group === "connections"
    ? "No connections"
    : group === "databases"
      ? "No databases"
      : group === "tables"
        ? "No tables"
        : group === "commands"
          ? "No commands"
          : "No open tabs";
}

function ItemIcon({ item }: { item: CommandBarItem }) {
  if (item.kind === "connection") {
    return <RiPlugLine className="size-4" />;
  }
  if (item.kind === "database") {
    return <RiDatabase2Line className="size-4" />;
  }
  if (item.kind === "table") {
    return <RiTableLine className="size-4" />;
  }
  if (item.kind === "command") {
    if (item.command === "disconnect") return <RiLogoutBoxRLine className="size-4" />;
    if (item.command === "new-connection") return <RiAddCircleLine className="size-4" />;
    return <RiShare2Line className="size-4" />;
  }
  return item.tab.type === "datatable" ? (
    <RiTableLine className="size-4" />
  ) : (
    <RiCodeBoxLine className="size-4" />
  );
}
