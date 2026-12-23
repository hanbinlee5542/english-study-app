import sharp from 'sharp'
for(const [file, size, inset] of [['apple-touch-icon',180,23],['icon-192',192,24],['icon-512',512,66],['icon-mask',512,92]]){
  const mark=await sharp('public/mark.svg',{density:1024}).resize(size-inset*2).png().toBuffer()
  await sharp({create:{width:size,height:size,channels:3,background:'#ffffff'}})
    .composite([{input:mark,top:inset,left:inset}]).png().toFile('public/'+file+'.png')
}
