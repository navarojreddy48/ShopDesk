import {defineConfig} from '@rsbuild/core'
import {pluginReact} from '@rsbuild/plugin-react'
export default defineConfig({
 plugins:[pluginReact()],
 source:{entry:{index:'./src/index.tsx'}},
 html:{template:'./src/index.html'},
 output:{assetPrefix:'./',distPath:{root:'dist'},sourceMap:false},
 performance:{prefetch:false}
})
