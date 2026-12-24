// Compiled (not run) by `npm run check:types`: the declarations accept the documented calls.
import { trace, posterize, Potrace, Posterizer } from '../js/index';

trace('in.png', (err, svg) => { if (!err && svg) svg.length; });
trace(Buffer.alloc(0), { turnPolicy: 'black', threshold: 128, width: 10 }, () => {});
posterize('in.png', { steps: [40, 80], fillStrategy: 'mean' }, (err, svg, p) => { if (p) p.getSVG(); });
const p = new Potrace({ optCurve: false });
p.loadImage('in.png', function (err) { if (!err) this.getPathTag('red', { x: 2, y: 2 }); });
const level: -1 = Potrace.THRESHOLD_AUTO;
const fill: 'spread' = Posterizer.FILL_SPREAD;
void level; void fill;
