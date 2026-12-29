import { BattleStage, CanvasRenderer } from './CanvasRenderer.js';
import { WebGLRenderer } from './WebGLRenderer.js';

/** @typedef {import('../bridge/contracts.js').QualityMode} QualityMode */

/**
 * One retained battle state, one active animation clock, at most one GL context.
 * First loss keeps Canvas live during recovery. Repeated loss pins this mount
 * to the compatibility backend so a failing driver cannot loop indefinitely.
 * @param {QualityMode} [initialQuality]
 */
export function createPhase0Renderer(initialQuality='high') {
  let quality=initialQuality;
  let stage=new BattleStage();
  let active=null, sleeping=null, host=null;
  let losses=0;

  function canvas(){
    if(active?.backend==='canvas2d')return;
    const next=new CanvasRenderer('compat',stage);
    next.mount(host);
    active?.destroy();
    active=next;
  }
  function contextEvent(event,driver){
    if(!host || (driver!==active && driver!==sleeping))return;
    if(event==='lost'){
      losses++;
      sleeping=driver;active=null;
      canvas();
      if(losses>=2){sleeping.destroy();sleeping=null;}
    }else if(event==='restored' && sleeping===driver && quality!=='compat' && losses<2){
      active.destroy();
      active=driver;sleeping=null;
      active.setQuality(quality);
      active.resume(host);
    }else if(event==='failed'){
      if(sleeping===driver){sleeping.destroy();sleeping=null;}
      if(active===driver)canvas();
    }
  }
  function select(){
    if(!host)return;
    if(quality==='compat'||losses>=2){
      sleeping?.destroy();sleeping=null;
      canvas();
    }else if(active?.backend==='webgl2'){
      active.setQuality(quality);
    }else if(!sleeping){
      const next=new WebGLRenderer(quality,stage,contextEvent);
      try {
        next.mount(host);
        active?.destroy();
        active=next;
      } catch {
        next.destroy();
        canvas();
      }
    }
  }
  function destroy(){
    active?.destroy();sleeping?.destroy();
    host=active=sleeping=null;
    stage=new BattleStage();
    losses=0;
  }
  return {
    get backend(){ return active?.backend??'unmounted'; },
    get quality(){ return active?.quality??quality; },
    get pixelRatio(){ return active?.stage.view?.inCombat ? active.dpr : undefined; },
    get scenePixelRatio(){ return active?.stage.view?.inCombat ? active.sceneDpr : undefined; },
    async mount(container){
      if(host)destroy();
      host=container;
      select();
    },
    setQuality(mode){ quality=mode;select(); },
    commit(view){ (active??stage).commit(view); },
    emit(event){ (active??stage).emit(event); },
    resize(layout){ (active??stage).resize(layout); },
    getDiagnostics(){
      if(active)return {...active.getDiagnostics(),contextLostCount:losses};
      return {backend:'unmounted',quality,fps:0,activeParticles:0,activeRigs:0,
        activeDecals:0,contextLostCount:losses,theme:stage.view?.theme??'corridor'};
    },
    destroy,
  };
}
