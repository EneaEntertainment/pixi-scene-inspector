import { Application, Cache, Ticker } from 'pixi.js';
import {
    configurePixiSceneInspectorTicker,
    installPixiSceneInspectorHotkey,
} from 'pixi-scene-inspector';
import { discardHintOnInspectorHotkey } from './discard-hint-on-hotkey';
import { buildDemoScene } from './scene';
import { DEMO_SAFE_HEIGHT, DEMO_SAFE_WIDTH } from './scene/layout';
import { createDemoTextures } from './textures';

function stretchCanvas(canvas: HTMLCanvasElement)
{
    const { clientWidth, clientHeight } = document.documentElement;
    const scale = Math.min(clientWidth / DEMO_SAFE_WIDTH, clientHeight / DEMO_SAFE_HEIGHT);

    canvas.style.width = `${Math.round(DEMO_SAFE_WIDTH * scale)}px`;
    canvas.style.height = `${Math.round(DEMO_SAFE_HEIGHT * scale)}px`;
}

async function main()
{
    const gameRoot = document.getElementById('game');

    if (!gameRoot)
    {
        throw new Error('#game root missing');
    }

    const app = new Application();

    await app.init({
        width      : DEMO_SAFE_WIDTH,
        height     : DEMO_SAFE_HEIGHT,
        background : '#1a1f2b',
    });

    gameRoot.appendChild(app.canvas);
    stretchCanvas(app.canvas);
    window.addEventListener('resize', () => stretchCanvas(app.canvas));

    const globals = globalThis as typeof globalThis & {
        __PIXI_APP__?: Application;
        __PIXI_CACHE__?: typeof Cache;
    };

    globals.__PIXI_APP__ = app;
    globals.__PIXI_CACHE__ = Cache;

    function setDemoTickerRunning(running: boolean)
    {
        const tickers = Ticker.shared !== app.ticker
            ? [app.ticker, Ticker.shared]
            : [app.ticker];

        for (const ticker of tickers)
        {
            if (running)
            {
                ticker.start();
            }
            else
            {
                ticker.stop();
            }
        }

        // eslint-disable-next-line no-console
        console.log(running ? 'ticker started' : 'ticker stopped');
    }

    configurePixiSceneInspectorTicker({
        stop()
        {
            setDemoTickerRunning(false);
        },

        start()
        {
            setDemoTickerRunning(true);
        },
    });

    const textures = createDemoTextures(app);
    const scene = await buildDemoScene(textures);

    app.stage.label = 'stage';
    app.stage.addChild(scene);

    const installedByDemo = installPixiSceneInspectorHotkey();

    if (installedByDemo)
    {
        // eslint-disable-next-line no-console
        console.info(
            '[pixi-scene-inspector] no extension hotkey detected — installed Shift+` in-page',
        );
    }
    else
    {
        // eslint-disable-next-line no-console
        console.info(
            '[pixi-scene-inspector] extension (or prior install) already owns Shift+` — demo did not add another listener',
        );
    }

    discardHintOnInspectorHotkey();
}

void main();
