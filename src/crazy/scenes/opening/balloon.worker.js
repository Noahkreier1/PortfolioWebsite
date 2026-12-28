import { letterData } from './balloon'

self.onmessage = ({ data: { char, step } }) => {
  const d = letterData(char, step)
  self.postMessage(d, [d.pos.buffer, d.nor.buffer, d.index.buffer, d.sdf.buffer])
}
