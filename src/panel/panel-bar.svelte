<script module lang="ts">
  declare const PSI_VERSION: string;
</script>

<script lang="ts">
  import { onMount } from "svelte";
  import TickerControls from "./ticker-controls.svelte";

  type Props = {
    message: string;
    source: string;
    showHelp: boolean;
    isolateLabel: string | null;
    highlightEnabled: boolean;
    onhighlightEnabledChange: (value: boolean) => void;
    rulersEnabled: boolean;
    onrulersEnabledChange: (value: boolean) => void;
    autoRefresh: boolean;
    liveRefreshAvailable: boolean;
    onautoRefreshChange: (value: boolean) => void;
    nameFilter: string;
    onnameFilterChange: (value: string) => void;
    ontoggleHelp: () => void;
    onrefresh: () => void;
    onBarReady?: (bar: HTMLElement) => void;
  };

  const {
    message,
    source,
    showHelp,
    isolateLabel,
    highlightEnabled,
    onhighlightEnabledChange,
    rulersEnabled,
    onrulersEnabledChange,
    autoRefresh,
    liveRefreshAvailable,
    onautoRefreshChange,
    nameFilter,
    onnameFilterChange,
    ontoggleHelp,
    onrefresh,
    onBarReady,
  }: Props = $props();

  let barEl: HTMLElement | undefined = $state();
  let leftEl: HTMLElement | undefined = $state();
  let centerEl: HTMLElement | undefined = $state();
  let rightEl: HTMLElement | undefined = $state();
  let titleEl: HTMLElement | undefined = $state();
  let metaEl: HTMLElement | undefined = $state();
  let helpEl: HTMLElement | undefined = $state();
  let compact = $state(false);
  let measureCtx: CanvasRenderingContext2D | null | undefined;

  function gapPx(el: HTMLElement): number {
    const raw = getComputedStyle(el).columnGap || getComputedStyle(el).gap;
    const value = Number.parseFloat(raw);

    return Number.isFinite(value) ? value : 0;
  }

  function textWidth(sample: HTMLElement, text: string): number {
    if (measureCtx === undefined) {
      measureCtx = document.createElement("canvas").getContext("2d");
    }

    if (measureCtx === null) {
      return sample.scrollWidth;
    }

    const style = getComputedStyle(sample);

    measureCtx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;

    return measureCtx.measureText(text).width;
  }

  function hiddenTitleWidth(): number {
    if (titleEl === undefined) {
      return 0;
    }

    const versionEl = titleEl.querySelector(".version");
    const versionText =
      versionEl instanceof HTMLElement ? (versionEl.textContent ?? "") : "";
    const gap = gapPx(titleEl);

    return (
      textWidth(titleEl, "Pixi Scene Inspector") +
      (versionText === "" ? 0 : gap + textWidth(titleEl, versionText))
    );
  }

  function hiddenMetaWidth(): number {
    if (metaEl === undefined) {
      return 0;
    }

    return textWidth(metaEl, message);
  }

  function naturalWidth(el: HTMLElement | undefined, hiddenWidth: () => number): number {
    if (el === undefined) {
      return 0;
    }

    if (el.scrollWidth > 0) {
      return el.scrollWidth;
    }

    return hiddenWidth();
  }

  function updateCompact() {
    if (
      barEl === undefined ||
      leftEl === undefined ||
      centerEl === undefined ||
      rightEl === undefined ||
      helpEl === undefined
    ) {
      return;
    }

    const style = getComputedStyle(barEl);
    const pad =
      Number.parseFloat(style.paddingLeft) +
      Number.parseFloat(style.paddingRight);
    const barGap = gapPx(barEl);
    const leftGap = gapPx(leftEl);
    const leftWidth = naturalWidth(titleEl, hiddenTitleWidth)
      + leftGap
      + naturalWidth(metaEl, hiddenMetaWidth)
      + leftGap
      + helpEl.offsetWidth;
    const rightWidth = Math.max(rightEl.offsetWidth, rightEl.scrollWidth);
    const needed = pad
      + (Math.max(leftWidth, rightWidth) * 2)
      + barGap
      + centerEl.offsetWidth
      + barGap;

    compact = needed > barEl.clientWidth + 0.5;
  }

  onMount(() => {
    if (barEl !== undefined) {
      onBarReady?.(barEl);
    }

    updateCompact();

    const observer = new ResizeObserver(() => {
      updateCompact();
    });

    if (barEl !== undefined) {
      observer.observe(barEl);
    }

    if (centerEl !== undefined) {
      observer.observe(centerEl);
    }

    if (rightEl !== undefined) {
      observer.observe(rightEl);
    }

    return () => {
      observer.disconnect();
    };
  });

  $effect(() => {
    void message;
    void isolateLabel;
    updateCompact();
  });
</script>

<header class="bar" class:compact bind:this={barEl}>
  <div class="bar-side bar-left" bind:this={leftEl}>
    <div class="title" bind:this={titleEl}>
      Pixi Scene Inspector
      <span class="version">{PSI_VERSION}</span>
    </div>
    <div class="meta" title={source} bind:this={metaEl}>{message}</div>
    <button
      type="button"
      class="help-btn"
      bind:this={helpEl}
      aria-label={showHelp ? "Close help" : "Keyboard shortcuts"}
      aria-pressed={showHelp}
      onclick={(e) => {
        ontoggleHelp();
        e.currentTarget.blur();
      }}
    >
      ?
    </button>
  </div>
  <div class="bar-center" bind:this={centerEl}>
    <TickerControls />
  </div>
  <div class="bar-side bar-right" bind:this={rightEl}>
    {#if isolateLabel !== null}
      <div class="iso">
        {isolateLabel}
      </div>
    {/if}
    <div class="filter">
      <input
        type="text"
        class="filter-input"
        placeholder="filter…"
        spellcheck="false"
        autocomplete="off"
        aria-label="Filter nodes by name"
        value={nameFilter}
        oninput={(e) => onnameFilterChange(e.currentTarget.value)}
      />
      {#if nameFilter.length > 0}
        <button
          type="button"
          class="filter-clear"
          aria-label="Clear filter"
          onclick={() => onnameFilterChange("")}
        >
          ×
        </button>
      {/if}
    </div>
    <label class="toggle">
      <input
        type="checkbox"
        checked={highlightEnabled}
        onchange={(e) => {
          onhighlightEnabledChange(e.currentTarget.checked);
          e.currentTarget.blur();
        }}
      />
      highlight
    </label>
    <label class="toggle">
      <input
        type="checkbox"
        checked={rulersEnabled}
        onchange={(e) => {
          onrulersEnabledChange(e.currentTarget.checked);
          e.currentTarget.blur();
        }}
      />
      rulers
    </label>
    <label
      class="toggle"
      class:disabled={!liveRefreshAvailable}
      title={liveRefreshAvailable
        ? undefined
        : "Set interval in extension settings"}
    >
      <input
        type="checkbox"
        checked={autoRefresh && liveRefreshAvailable}
        disabled={!liveRefreshAvailable}
        onchange={(e) => {
          onautoRefreshChange(e.currentTarget.checked);
          e.currentTarget.blur();
        }}
      />
      live
    </label>
    <button
      type="button"
      class="btn"
      onclick={(e) => {
        onrefresh();
        e.currentTarget.blur();
      }}>Refresh</button>
  </div>
</header>

<style>
  .bar {
    display: grid;
    flex-shrink: 0;
    grid-template-columns: 1fr auto 1fr;
    gap: 12px;
    align-items: center;
    padding: 8px 12px;
    border-bottom: 2px solid #2e2e2e;
    background: #3a3a3a;
  }

  .bar.compact {
    grid-template-columns: auto auto 1fr;
  }

  .bar.compact .title,
  .bar.compact .meta {
    display: none;
  }

  .bar-side {
    display: flex;
    gap: 12px;
    align-items: center;
    min-width: 0;
  }

  .bar-left {
    justify-self: start;
  }

  .bar-right {
    flex-wrap: nowrap;
    justify-self: end;
  }

  .bar-center {
    display: flex;
    align-items: center;
    justify-content: center;
    min-width: 0;
  }

  .title {
    display: flex;
    flex-shrink: 0;
    gap: 6px;
    align-items: baseline;
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 0.02em;
  }

  .version {
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0;
  }

  .meta {
    overflow: hidden;
    font-size: 11px;
    color: #bdbdbd;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .help-btn {
    display: flex;
    flex-shrink: 0;
    align-items: center;
    justify-content: center;
    width: 18px;
    height: 18px;
    padding: 0;
    font-family: inherit;
    font-size: 12px;
    font-weight: 700;
    line-height: 1;
    color: #bdbdbd;
    cursor: pointer;
    background: transparent;
    border: 1.5px solid #bdbdbd;
    border-radius: 50%;
  }

  .help-btn:hover,
  .help-btn[aria-pressed="true"] {
    color: #111;
    background: #fff;
    border-color: #111;
  }

  .iso {
    flex-shrink: 0;
    max-width: 420px;
    overflow: hidden;
    font-size: 11px;
    color: #ffe066;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .toggle {
    display: flex;
    gap: 6px;
    align-items: center;
    font-size: 11px;
    color: #cfcfcf;
    user-select: none;
  }

  .toggle.disabled {
    opacity: 0.45;
  }

  .filter {
    position: relative;
    display: flex;
    flex-shrink: 0;
    align-items: center;
  }

  .filter-input {
    width: 120px;
    padding: 3px 20px 3px 6px;
    font-family: inherit;
    font-size: 11px;
    color: #f0f0f0;
    background: #2e2e2e;
    border: 1.5px solid #111;
    outline: none;
  }

  .filter-input::placeholder {
    color: #888;
  }

  .filter-input:focus {
    border-color: #ffe066;
  }

  .filter-clear {
    position: absolute;
    top: 50%;
    right: 2px;
    display: flex;
    flex-shrink: 0;
    align-items: center;
    justify-content: center;
    width: 16px;
    height: 16px;
    padding: 0;
    font-family: inherit;
    font-size: 13px;
    font-weight: 700;
    line-height: 1;
    color: #ffe066;
    cursor: pointer;
    background: transparent;
    border: 0;
    border-radius: 3px;
    transform: translateY(-50%);
  }

  .filter-clear:hover {
    color: #fff3a8;
  }

  .btn {
    padding: 4px 10px;
    font-family: inherit;
    font-size: 11px;
    font-weight: 700;
    color: #111;
    cursor: pointer;
    background: #fff;
    border: 1.5px solid #111;
    box-shadow: 2px 2px 0 #111;
  }

  .btn:active {
    transform: translate(1px, 1px);
    box-shadow: 1px 1px 0 #111;
  }
</style>
