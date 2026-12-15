import {readFile,writeFile,readdir,unlink} from 'node:fs/promises'
import {gzipSync} from 'node:zlib'
import sharp from 'sharp'
import {generateMaps,rules} from 'threejs-tree-gen'
import {presets,treeOptions} from './src/trees.js'

// GitHub Pages serves binary assets verbatim. Compress only the deploy copy.
for(const file of await readdir('dist')){
  if(!file.endsWith('.glb'))continue
  const path='dist/'+file
  await writeFile(path+'.bin',gzipSync(await readFile(path),{level:9}))
  await unlink(path)
}

// The garden's Lambert shader only samples albedo. Bake that channel once
// per species, keeping the full close-up geometry procedural at runtime.
for(const type of Object.keys(presets)){
  const recipe=rules(treeOptions(type))
  for(const kind of ['bark','leaf']){
    const {width,height,data}=generateMaps(recipe,kind).albedo.image
    await sharp(data,{raw:{width,height,channels:4}})
      .webp({quality:94,alphaQuality:100})
      .toFile('dist/'+type+'-'+kind+'.webp')
  }
}
