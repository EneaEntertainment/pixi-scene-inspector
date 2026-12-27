// @ts-check
import esbuild from 'esbuild';
import sveltePlugin from 'esbuild-svelte';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import svelteConfig from './svelte.config.js';

const cwd = path.dirname(fileURLToPath(import.meta.url));
const outdir = path.resolve(cwd, 'build');
const firefoxOutdir = path.resolve(cwd, 'build-firefox');
const srcDir = path.resolve(cwd, 'src');

const WATCH = process.argv.includes('--watch');

const PSI_VERSION = JSON.parse(
    fs.readFileSync(path.join(cwd, 'package.json'), 'utf8'),
).version;

fs.rmSync(outdir, { recursive: true, force: true });
fs.mkdirSync(outdir, { recursive: true });
fs.rmSync(firefoxOutdir, { recursive: true, force: true });
fs.mkdirSync(firefoxOutdir, { recursive: true });

for (const file of ['manifest.json', 'icon.png', 'settings.html'])
{
    const from = path.join(srcDir, file);

    if (fs.existsSync(from))
    {
        fs.copyFileSync(from, path.join(outdir, file));
    }
}

function writeFirefoxExtension()
{
    fs.mkdirSync(firefoxOutdir, { recursive: true });

    const manifest = JSON.parse(fs.readFileSync(path.join(srcDir, 'manifest.json'), 'utf8'));

    manifest.browser_specific_settings = {
        gecko: {
            id: 'pixi-scene-inspector@eneaentertainment.github.io',
            strict_min_version: '128.0',
            data_collection_permissions: {
                required: ['none'],
            },
        },
    };

    fs.writeFileSync(
        path.join(firefoxOutdir, 'manifest.json'),
        JSON.stringify(manifest, null, 2) + '\n',
    );

    for (const file of ['icon.png', 'settings.html'])
    {
        const from = path.join(srcDir, file);

        if (fs.existsSync(from))
        {
            fs.copyFileSync(from, path.join(firefoxOutdir, file));
        }
    }

    for (const file of ['content-hook.js', 'content-dock.js', 'content-bridge.js', 'settings.js'])
    {
        const from = path.join(outdir, file);

        if (fs.existsSync(from))
        {
            fs.copyFileSync(from, path.join(firefoxOutdir, file));
        }
    }
}

const sharedPlugins = [
    sveltePlugin({
        preprocess: svelteConfig.preprocess,
        compilerOptions: { css: 'injected' },
    }),
];

const ctx = await esbuild.context({
    define: {
        WATCH: JSON.stringify(WATCH),
        PSI_VERSION: JSON.stringify(PSI_VERSION),
        'process.env.NODE_ENV': JSON.stringify(WATCH ? 'development' : 'production'),
    },
    entryPoints: [
        path.join(srcDir, 'content-hook.ts'),
        path.join(srcDir, 'content-dock.ts'),
        path.join(srcDir, 'content-bridge.ts'),
        path.join(srcDir, 'settings.ts'),
    ],
    mainFields: ['svelte', 'browser', 'module', 'main'],
    conditions: WATCH ? undefined : ['production'],
    bundle: true,
    minify: !WATCH,
    outdir,
    format: 'iife',
    target: 'chrome120',
    plugins: [
        ...sharedPlugins,
        {
            name: 'copy-firefox-extension',
            setup(build)
            {
                build.onEnd((result) =>
                {
                    if (result.errors.length > 0)
                    {
                        return;
                    }

                    writeFirefoxExtension();
                });
            },
        },
    ],
    logLevel: 'info',
});

const packageCtx = await esbuild.context({
    define: {
        WATCH: JSON.stringify(false),
        PSI_VERSION: JSON.stringify(PSI_VERSION),
        'process.env.NODE_ENV': JSON.stringify(WATCH ? 'development' : 'production'),
    },
    entryPoints: [path.join(srcDir, 'index.ts')],
    mainFields: ['svelte', 'browser', 'module', 'main'],
    conditions: WATCH ? undefined : ['production'],
    bundle: true,
    minify: !WATCH,
    outfile: path.join(outdir, 'index.js'),
    format: 'esm',
    target: 'es2022',
    plugins: sharedPlugins,
    logLevel: 'info',
});

if (WATCH)
{
    await Promise.all([ctx.watch(), packageCtx.watch()]);
    await ctx.serve({ port: 10809, cors: { origin: '*' } });

    // eslint-disable-next-line no-console
    console.log('Watching… load unpacked extension from ./build (Firefox: ./build-firefox)');
}
else
{
    await Promise.all([ctx.rebuild(), packageCtx.rebuild()]);
    await Promise.all([ctx.dispose(), packageCtx.dispose()]);
}

fs.copyFileSync(
    path.join(srcDir, 'public.d.ts'),
    path.join(outdir, 'index.d.ts'),
);

writeFirefoxExtension();
