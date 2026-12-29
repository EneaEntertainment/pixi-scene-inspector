<script lang="ts">
  type Props = {
    onclose: () => void;
  };

  const { onclose }: Props = $props();

  function close() {
    onclose();
  }
</script>

<div class="help">
  <div class="help-head">
    <h2 class="help-title">Keyboard shortcuts</h2>
    <button type="button" class="btn" onclick={close}>Close</button>
  </div>
  <dl class="help-list">
    <div class="help-row">
      <dt><kbd>Click</kbd></dt>
      <dd>Select node</dd>
    </div>
    <div class="help-row">
      <dt>Hover</dt>
      <dd>Show the hovered node's bounds on the canvas</dd>
    </div>
    <div class="help-row">
      <dt><kbd>⇧/Shift</kbd> or <kbd>⌘/Ctrl</kbd>+click</dt>
      <dd>Multi-select</dd>
    </div>
    <div class="help-row">
      <dt><kbd>Click</kbd> again or <kbd>+</kbd> / <kbd>=</kbd></dt>
      <dd>Expand one level</dd>
    </div>
    <div class="help-row">
      <dt><kbd>⌥/Alt</kbd>+click or <kbd>-</kbd> / <kbd>_</kbd></dt>
      <dd>Collapse one level</dd>
    </div>
    <div class="help-row">
      <dt>
        <kbd>⌘</kbd>+<kbd>⌥</kbd> / <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+click on
        canvas
      </dt>
      <dd>
        Select node under cursor; click again without moving to cycle
        overlapping nodes
      </dd>
    </div>
    <div class="help-row">
      <dt>
        <kbd>⇧</kbd>+<kbd>⌘</kbd>+<kbd>⌥</kbd> /
        <kbd>Shift</kbd>+<kbd>Ctrl</kbd>+<kbd>Alt</kbd>+click on canvas
      </dt>
      <dd>
        Cycle overlapping nodes backward from the current pick, wrapping
        around like ⌘+⌥ / Ctrl+Alt+click
      </dd>
    </div>
    <div class="help-row">
      <dt><kbd>←</kbd> <kbd>→</kbd></dt>
      <dd>Move among siblings (from primary; replaces a multi-selection)</dd>
    </div>
    <div class="help-row">
      <dt><kbd>↑</kbd> <kbd>↓</kbd></dt>
      <dd>Parent / first child (↓ expands; replaces a multi-selection)</dd>
    </div>
    <div class="help-row">
      <dt><kbd>⌥/Alt</kbd>+arrows</dt>
      <dd>First/last sibling · root / deepest first child</dd>
    </div>
    <div class="help-row">
      <dt><kbd>I</kbd></dt>
      <dd>
        Isolate selected subtree (enter needs one node; press again to exit)
      </dd>
    </div>
    <div class="help-row">
      <dt><kbd>H</kbd></dt>
      <dd>
        Toggle visible on selected nodes (blocked for Scene3D, Camera3D, camera
        ancestors)
      </dd>
    </div>
    <div class="help-row">
      <dt><kbd>W</kbd> <kbd>E</kbd> <kbd>R</kbd></dt>
      <dd>
        3D gizmo mode when highlight is on and a 3D node is selected: move /
        rotate / scale (or the mode buttons in the top-right corner)
      </dd>
    </div>
    <div class="help-row">
      <dt><kbd>X</kbd></dt>
      <dd>
        Toggle 3D gizmo local / world space (move and rotate; scale is always
        local)
      </dd>
    </div>
    <div class="help-row">
      <dt>Drag</dt>
      <dd>Reparent selected node(s)</dd>
    </div>
    <div class="help-row">
      <dt>Drag from top / left ruler</dt>
      <dd>
        Add a horizontal / vertical guide (whole pixels); drop outside the
        canvas to remove it
      </dd>
    </div>
    <div class="help-row">
      <dt><kbd>⌘/Ctrl</kbd> + highlight move / scale drag</dt>
      <dd>Snap selection bounds edges to guides; nodes with an anchor also snap the anchor</dd>
    </div>
    <div class="help-row">
      <dt><kbd>⌥/Alt</kbd> + scrub / arrows / 3D gizmo drag</dt>
      <dd>Snap value or transform to nearest step</dd>
    </div>
    <div class="help-row">
      <dt><kbd>Esc</kbd></dt>
      <dd>
        Clear selection / cancel drag and restore value / cancel node drag /
        close this help
      </dd>
    </div>
    <div class="help-row">
      <dt><kbd>Shift</kbd>+<kbd>Esc</kbd></dt>
      <dd>
        Restore selection cleared by Esc (if nothing else is selected and the
        tree is unchanged)
      </dd>
    </div>
    <div class="help-row">
      <dt>
        <kbd>⌘/Ctrl</kbd>+<kbd>C</kbd> then <kbd>⌘/Ctrl</kbd>+<kbd>V</kbd>
      </dt>
      <dd>Move selected node(s) under the current selection</dd>
    </div>
    <div class="help-row">
      <dt><kbd>⌘/Ctrl</kbd>+<kbd>Z</kbd></dt>
      <dd>
        Undo the last edit; press again to redo it. Skipped if the game changed
        the value since
      </dd>
    </div>
    <div class="help-row">
      <dt><kbd>?</kbd></dt>
      <dd>Toggle this help</dd>
    </div>
  </dl>
  <p class="help-note">
    Selected node is exposed as <code>$pixi</code> in the page console.
  </p>
</div>

<style>
  .help {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 16px;
    padding: 24px 32px;
    overflow: auto;
  }

  .help-head {
    display: flex;
    gap: 12px;
    align-items: center;
  }

  .help-title {
    margin: 0;
    font-size: 14px;
    font-weight: 700;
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

  .help-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin: 0;
    max-width: 560px;
  }

  .help-row {
    display: grid;
    grid-template-columns: minmax(140px, 220px) 1fr;
    gap: 12px;
    align-items: baseline;
  }

  .help-row dt {
    margin: 0;
    font-size: 11px;
    color: #ffe066;
  }

  .help-row dd {
    margin: 0;
    font-size: 12px;
    color: #f0f0f0;
  }

  .help-row kbd {
    display: inline-block;
    padding: 1px 5px;
    font-family: inherit;
    font-size: 11px;
    color: #111;
    background: #fff;
    border: 1.5px solid #111;
    box-shadow: 1px 1px 0 #111;
  }

  .help-note {
    margin: 0;
    max-width: 560px;
    font-size: 11px;
    color: #cfcfcf;
  }

  .help-note code {
    color: #ffe066;
  }
</style>
