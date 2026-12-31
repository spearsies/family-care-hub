import vinext from "vinext";
import { defineConfig } from "vite";
import { cloudflare } from "@cloudflare/vite-plugin";
export default defineConfig({
  plugins: [
    vinext(),
    cloudflare({configPath:process.env.FCH_BUILD_CALENDAR_STAGING==="1"?"./wrangler.calendar-staging.jsonc":"./wrangler.jsonc",viteEnvironment:{name:"rsc",childEnvironments:["ssr"]},inspectorPort:false}),
  ],
});
