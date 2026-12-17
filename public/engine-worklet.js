import {EngineDSP} from './engine-dsp.js';

// The engine model (engine-dsp.js) on the audio thread: the game posts the
// engine's state each frame ({engine, rpm, throttle, boost, nitro, electric, cut,
// cockpit, volume}); the model eases between them as it runs.
class EngineProcessor extends AudioWorkletProcessor{
 constructor(options){
  super();this.dsp=new EngineDSP(sampleRate);
  const first=options?.processorOptions;if(first)this.dsp.set(first);
  this.port.onmessage=e=>{if(e.data&&typeof e.data==='object')this.dsp.set(e.data);};
 }
 process(inputs,outputs){
  const out=outputs[0];if(!out||!out.length)return true;
  this.dsp.process(out[0],out[1]||out[0],out[0].length);
  return true;
 }
}
registerProcessor('northline-engine',EngineProcessor);
