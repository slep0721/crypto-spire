import { CanvasRenderer } from './CanvasRenderer.js';
import { walkLayers } from './rigs/RigEngine.js';
import {
  createActorProgram, createSpriteProgram, createBurnDissolveFilter, createHitFlashFilter,
  createPaperVignetteFilter, createPortraitRimLightFilter,
} from './shaders/shaders.js';

const colors=new Map();
function rgb(color) {
  if(!colors.has(color)){
    const hex=String(color).replace('#','');
    let data;
    if(/^[a-f0-9]{6}$/i.test(hex)){
      const n=parseInt(hex,16);
      data=[n>>16,(n>>8)&255,n&255];
    }else{
      const ctx=document.createElement('canvas').getContext('2d');
      ctx.fillStyle=color;ctx.fillRect(0,0,1,1);
      data=Array.from(ctx.getImageData(0,0,1,1).data.slice(0,3));
    }
    if(colors.size>64)colors.clear();
    colors.set(color,data.map(x=>x/255));
  }
  return colors.get(color);
}

export class WebGLRenderer extends CanvasRenderer {
  constructor(quality='high',stage,notify=()=>{}){
    super(quality,stage);
    this.notify=notify;
    this.lost=event=>{
      event.preventDefault();
      this.contextLostCount++;
      this.pause();
      this.notify('lost',this);
    };
    this.restored=()=>{
      try {
        this.initResources();
        this.notify('restored',this);
      } catch { this.notify('failed',this); }
    };
  }
  createContext(){
    const gl=this.canvas.getContext('webgl2',{alpha:false,depth:false,stencil:false,
      antialias:false,premultipliedAlpha:true,preserveDrawingBuffer:false,
      powerPreference:this.quality==='eco'?'low-power':'default'});
    if(!gl)throw Error('無法初始化 WebGL2');
    this.gl=gl;
    this.backend='webgl2';
    this.canvas.addEventListener('webglcontextlost',this.lost);
    this.canvas.addEventListener('webglcontextrestored',this.restored);
    this.initResources();
  }
  initResources(){
    const gl=this.gl;
    this.textures=new Map();
    this.paperCache=null;
    this.roomTarget=null;
    this.serial=0;
    this.programs={
      sprite:createSpriteProgram(gl),
      actor:createActorProgram(gl),
      paper:createPaperVignetteFilter(gl),
    };
    // A device may reject the combined shader under a tight instruction limit.
    // Each simpler pass can still stand alone, with sprites as the last fallback.
    if(!this.programs.actor){
      this.programs.rim=createPortraitRimLightFilter(gl);
      this.programs.hit=createHitFlashFilter(gl);
      this.programs.burn=createBurnDissolveFilter(gl);
    }
    if(!this.programs.sprite)throw Error('基本貼圖著色器無法編譯');
    this.quad=gl.createBuffer();
    if(!this.quad)throw Error('無法建立頂點緩衝區');
    gl.bindBuffer(gl.ARRAY_BUFFER,this.quad);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([0,0,1,0,0,1,1,1]),gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
    gl.enable(gl.BLEND);
    gl.clearColor(.044,.038,.075,1);
    this.maxSize=gl.getParameter(gl.MAX_TEXTURE_SIZE);
  }
  createTexture(){
    const gl=this.gl;
    const texture=gl.createTexture();
    if(!texture)throw Error('無法建立貼圖');
    const target=gl.TEXTURE_2D;
    gl.bindTexture(target,texture);
    gl.texParameteri(target,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(target,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    return texture;
  }
  texture(ink){
    if(ink===this.currentInk)return;
    this.currentInk=ink;
    const gl=this.gl;
    let entry=this.textures.get(ink);
    if(!entry){
      const texture=this.createTexture();
      let source=ink;
      if(Math.max(ink.width,ink.height)>this.maxSize) {
        const scale=this.maxSize/Math.max(ink.width,ink.height);
        source=document.createElement('canvas');
        source.width=Math.ceil(ink.width*scale); source.height=Math.ceil(ink.height*scale);
        source.getContext('2d').drawImage(ink,0,0,source.width,source.height);
      }
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
      entry={texture,last:this.serial};
      this.textures.set(ink,entry);
    }else{
      gl.bindTexture(gl.TEXTURE_2D,entry.texture);
      entry.last=this.serial;
    }
  }
  use(pass,additive=false){
    const gl=this.gl;
    if(pass!==this.current){
      gl.useProgram(pass.program);
      gl.uniform2f(pass.uViewport,this.stage.layout.width,this.stage.layout.height);
      this.current=pass;
    }
    if(this.additive!==additive){
      gl.blendFunc(gl.ONE,additive?gl.ONE:gl.ONE_MINUS_SRC_ALPHA);
      this.additive=additive;
    }
  }
  draw(ink,w) {
    const gl=this.gl,p=this.programs;
    const fx=w.burn||w.flash||w.light;
    const pass=fx?p.actor??(w.burn?p.burn:w.flash?p.hit:p.rim)??p.sprite:p.sprite;
    this.use(pass,!!w.additive);
    this.texture(ink);
    gl.uniform3f(pass.uX,w.a*ink.width,w.c*ink.height,w.x);
    gl.uniform3f(pass.uY,w.b*ink.width,w.d*ink.height,w.y);
    gl.uniform1f(pass.uAlpha,w.alpha);
    if(fx){
      const l=w.light;
      gl.uniform2f(pass.uTexel,1/ink.width,1/ink.height);
      gl.uniform4f(pass.uEffect,w.flash,w.burn,(l?.direction??1)*(w.a<0?-1:1),w.portrait?1:0);
      if(l){
        const [r,g,b]=rgb(l.color);
        gl.uniform4f(pass.uLight,r,g,b,l.strength);
      }else gl.uniform4f(pass.uLight,0,0,0,0);
    }
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  }
  screenQuad(pass,flip=false){
    const gl=this.gl,{width,height}=this.stage.layout;
    this.use(pass);
    gl.uniform3f(pass.uX,width,0,0);
    gl.uniform3f(pass.uY,0,flip?-height:height,flip?height:0);
    if(flip)gl.uniform1f(pass.uAlpha,1);
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  }
  releaseTarget(target){
    if(!target?.texture)return;
    this.gl.deleteFramebuffer(target.fbo);
    this.gl.deleteTexture(target.texture);
  }
  createTarget(){
    const gl=this.gl,width=this.roomWidth,height=this.roomHeight;
    const fbo=gl.createFramebuffer();
    if(!fbo)return {width,height};
    const texture=this.createTexture();
    gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,width,height);
    gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
    const complete=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    if(complete)return {width,height,fbo,texture};
    this.releaseTarget({fbo,texture});
    return {width,height};
  }
  drawPaper(){
    const gl=this.gl,cache=this.paperCache;
    if(!cache.texture)return this.screenQuad(this.programs.paper);
    gl.bindTexture(gl.TEXTURE_2D,cache.texture);
    // Framebuffer textures use the opposite Y origin to HTML image uploads.
    this.screenQuad(this.programs.sprite,true);
  }
  blitRoom(target){
    const gl=this.gl;
    gl.disable(gl.BLEND);
    gl.bindTexture(gl.TEXTURE_2D,target.texture);
    this.currentInk=null;
    this.screenQuad(this.programs.sprite,true);
    gl.enable(gl.BLEND);
  }
  drawPatch(patch,target){
    const {gl,stage,canvas}=this;
    const {width,height}=patch.canvas;
    // Reuse the one GL context and its lighting shaders. The viewport maps
    // the native-resolution actor bounds into the lower-left of the buffer.
    // Very wide co-op parties can span more than one buffer.
    gl.enable(gl.SCISSOR_TEST);
    for(let y=0;y<height;y+=canvas.height)for(let x=0;x<width;x+=canvas.width){
      const w=Math.min(width-x,canvas.width),h=Math.min(height-y,canvas.height);
      gl.scissor(0,0,w,h);
      gl.viewport(-patch.x-x,patch.y+y+h-patch.height,patch.width,patch.height);
      this.blitRoom(target);
      walkLayers(stage.foreground,this.draw,stage.layout);
      if(this.programs.paper)this.drawPaper();
      patch.ctx.drawImage(canvas,0,canvas.height-h,w,h,x,y,w,h);
    }
    gl.disable(gl.SCISSOR_TEST);
  }
  drawRoom(patch){
    const {gl,stage,roomWidth,roomHeight}=this;
    const {width,height}=this.canvas;
    const split=!!patch || roomWidth!==width || roomHeight!==height;
    if(this.roomTarget && (!split || this.roomTarget.width!==roomWidth || this.roomTarget.height!==roomHeight)){
      this.releaseTarget(this.roomTarget);
      this.roomTarget=null;
    }
    if(split)this.roomTarget??=this.createTarget();
    // Keep paper cached at the backdrop's resolution. Only the room gets
    // stretched. Actors, particles and numbers are drawn on top at display DPI.
    if(this.programs.paper && (this.paperCache?.width!==roomWidth || this.paperCache.height!==roomHeight)){
      this.releaseTarget(this.paperCache);
      this.paperCache=this.createTarget();
      if(this.paperCache.fbo){
        gl.bindFramebuffer(gl.FRAMEBUFFER,this.paperCache.fbo);
        gl.viewport(0,0,roomWidth,roomHeight);
        gl.disable(gl.BLEND);
        this.screenQuad(this.programs.paper);
        gl.enable(gl.BLEND);
        gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      }
    }
    const target=this.roomTarget;
    if(target?.fbo){
      gl.bindFramebuffer(gl.FRAMEBUFFER,target.fbo);
      gl.viewport(0,0,roomWidth,roomHeight);
    }else gl.viewport(0,0,width,height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    walkLayers(stage.scene.root,this.draw,stage.layout);
    if(target?.fbo){
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      if(patch)this.drawPatch(patch,target);
      gl.viewport(0,0,width,height);
      this.blitRoom(target);
    }else if(patch){
      patch.canvas.remove();
      return false;
    }
    return !!patch;
  }
  render(){
    const gl=this.gl;
    if(gl.isContextLost())return;
    try {
      this.serial++;
      this.current=null;this.additive=null;this.currentInk=null;
      const stage=this.stage;
      if(this.drawRoom(this.fitPatch())){
        walkLayers(stage.scene.air,this.draw,stage.layout);
        walkLayers(stage.vfx.root,this.draw,stage.layout);
      }else walkLayers(stage.foreground,this.draw,stage.layout);
      if(this.programs.paper)this.drawPaper();
      if(this.serial%45===0){
        for(const [ink,entry] of this.textures)if(this.serial-entry.last>45){
          gl.deleteTexture(entry.texture);
          this.textures.delete(ink);
        }
      }
    }catch{
      if(!gl.isContextLost())this.notify('failed',this);
    }
  }
  commit(view){
    const leaving=this.stage.view?.inCombat && !view.inCombat;
    super.commit(view);
    // The periodic sweep only runs while painting. Release the old murals
    // and the full-size overlay before the map, store or title stays idle.
    if(leaving)this.releaseTextures();
  }
  releaseTextures(){
    const gl=this.gl;
    if(gl && !gl.isContextLost()){
      for(const entry of this.textures?.values()??[])gl.deleteTexture(entry.texture);
      this.releaseTarget(this.roomTarget);
      this.releaseTarget(this.paperCache);
    }
    this.textures?.clear();
    this.roomTarget=this.paperCache=this.currentInk=null;
  }
  destroy(){
    this.canvas?.removeEventListener('webglcontextlost',this.lost);
    this.canvas?.removeEventListener('webglcontextrestored',this.restored);
    this.releaseTextures();
    const gl=this.gl;
    if(gl && !gl.isContextLost()){
      for(const pass of Object.values(this.programs??{}))if(pass)gl.deleteProgram(pass.program);
      if(this.quad)gl.deleteBuffer(this.quad);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
    this.gl=null;
    super.destroy();
  }
}
