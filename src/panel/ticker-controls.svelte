<script lang="ts">
  import { onMount } from "svelte";
  import { readAppTickerState, toggleAppTicker } from "../page-ops/ticker";

  let available = $state(false);
  let started = $state(true);

  function syncFromApp() {
    const state = readAppTickerState();

    if (state === null) {
      available = false;

      return;
    }

    available = true;
    started = state.started;
  }

  function onToggle() {
    toggleAppTicker();
    syncFromApp();
  }

  onMount(() => {
    syncFromApp();

    const timerId = window.setInterval(syncFromApp, 250);

    return () => {
      window.clearInterval(timerId);
    };
  });
</script>

{#if available}
  <button
    type="button"
    class="ticker-toggle"
    class:play={!started}
    aria-label={started ? "Stop ticker" : "Resume ticker"}
    title={started ? "Stop ticker" : "Resume ticker"}
    onclick={(e) => {
      onToggle();
      e.currentTarget.blur();
    }}
  >
    {#if started}
      <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
        <rect x="4.1" y="4.1" width="7.8" height="7.8" rx="0.6" fill="currentColor" />
      </svg>
    {:else}
      <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
        <path fill="currentColor" d="M5.2 3.1v9.8l8.1-4.9z" />
      </svg>
    {/if}
  </button>
{/if}

<style>
  .ticker-toggle {
    display: flex;
    flex-shrink: 0;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 24px;
    padding: 0;
    color: #fff;
    cursor: pointer;
    background: #4772b3;
    border: 0;
    border-radius: 4px;
  }

  .ticker-toggle.play {
    background: #3d9a4a;
  }
</style>
