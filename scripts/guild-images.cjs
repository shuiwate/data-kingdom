// Export responsive renditions of the existing game art. Run with sharp available to Node.
const sharp = require('sharp')
const fs = require('node:fs')
const directory = 'public/guild/compact/'
fs.mkdirSync(directory, {recursive:true})
const image = name => sharp('public/guild/'+name+'.webp')
async function save(source,name,max=260) {
  const data = await source.webp({quality:75, effort:5}).toBuffer()
  if (data.length > max * 1024) throw Error(name+' exceeds budget')
  fs.writeFileSync(directory+name+'.webp',data)
  console.log(name,data.length)
}
async function exportScenes() {
  await save(image('observatory').extract({left:868,top:0,width:800,height:941}).resize(688),'cover')
  for (const i of [0,1,2,3]) {
    await save(image('sentinels').extract({left:i%2*627,top:Math.floor(i/2)*627,width:627,height:627}).resize(256),'guard-'+i,64)
  }
  // Map anchors are independent of the desktop map. Each chapter keeps its own aspect ratio.
  for(const [i,[left,top,height]] of [[0,400,540],[405,192,510],[895,0,486],[1012,544,392]].entries()){
    await save(image('atlas').extract({left,top,width:660,height}).resize(560),'region-'+i,90)
  }
}
exportScenes().catch(e=>{console.error(e);process.exitCode=1})
