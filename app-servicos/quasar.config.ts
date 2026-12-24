// https://v2.quasar.dev/quasar-cli-vite/quasar-config-file

import { defineConfig } from "#q-app/wrappers";

export default defineConfig((/* ctx */) => {
  return {
    boot: ["axios", "marca", "socket"],

    css: ["app.scss"],

    extras: ["material-icons", "roboto-font"],

    build: {
      target: {
        browser: "baseline-widely-available",
        node: "node22",
      },

      typescript: {
        strict: true,
        vueShim: true,
      },

      // O app roda na raiz do domínio da empresa; história limpa (o nginx devolve index.html).
      vueRouterMode: "history",

      env: {
        URL_API: process.env.URL_API,
      },

      vitePlugins: [
        [
          "vite-plugin-checker",
          {
            vueTsc: !process.env.SKIP_TYPE_CHECK,
            eslint: {
              lintCommand:
                'eslint -c ./eslint.config.js "./src*/**/*.{ts,js,mjs,cjs,vue}"',
              useFlatConfig: true,
            },
            overlay: false,
          },
          { server: false },
        ],
      ],
    },

    devServer: {
      host: process.env.URL_APP ?? "0.0.0.0",
      port: Number(process.env.PORT ?? 9100),
      // HTTPS com certificado autoassinado do Quasar: fora de localhost o navegador só libera localização e PWA em
      // origem segura. DEV_HTTPS=false volta ao http (lembre de cadastrar a origem certa nos domínios da empresa).
      https: process.env.DEV_HTTPS !== "false",
      open: true,
      allowedHosts: true,
    },

    framework: {
      config: {},
      plugins: ["Notify", "Loading", "Dialog"],
    },

    animations: [],

    pwa: {
      workboxMode: "GenerateSW",
      // O manifest vem do backend por empresa e é injetado pelo boot `marca`;
      // por isso o <link rel="manifest"> estático não é gerado.
      injectPwaMetaTags: false,
      extendGenerateSWOptions(cfg) {
        // env-config.js é gerado pelo entrypoint do container: nunca vai no precache.
        cfg.globIgnores = [...(cfg.globIgnores ?? []), "env-config.js"];
        cfg.runtimeCaching = [
          ...(cfg.runtimeCaching ?? []),
          {
            urlPattern: ({ url }: { url: URL }) =>
              url.pathname === "/env-config.js",
            handler: "NetworkFirst",
            options: { cacheName: "env-config" },
          },
        ];
      },
    },
  };
});
