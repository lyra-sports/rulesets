import { type Ruleset } from '../index.js'

import ijruSpeed100 from '../models/competition-events/ijru.speed@1.0.0.js'
import svgfRhFreestyle2027 from '../models/competition-events/svgf-rh.freestyle@2027.js'
import svgfRhOverall2025 from '../models/overalls/svgf-rh.overall@2025.js'

import eSvgfFsDdDdpfRh4752027 from '../preconfigured/competition-events/svgf/2027/e.svgf.fs.dd.ddpf-rh.4.75@2027.js'
import eSvgfFsDdDdsfRh3752027 from '../preconfigured/competition-events/svgf/2027/e.svgf.fs.dd.ddsf-rh.3.75@2027.js'
import eSvgfFsSrSrifRh1752027 from '../preconfigured/competition-events/svgf/2027/e.svgf.fs.sr.srif-rh.1.75@2027.js'
import eSvgfFsSrSrpfRh2752027 from '../preconfigured/competition-events/svgf/2027/e.svgf.fs.sr.srpf-rh.2.75@2027.js'
import eSvgfFsSrSrtfRh4752027 from '../preconfigured/competition-events/svgf/2027/e.svgf.fs.sr.srtf-rh.4.75@2027.js'
import eSvgfSpDdDdsr44x302027 from '../preconfigured/competition-events/svgf/2027/e.svgf.sp.dd.ddsr.4.4x30@2027.js'
import eSvgfSpDdDdss3602027 from '../preconfigured/competition-events/svgf/2027/e.svgf.sp.dd.ddss.3.60@2027.js'
import eSvgfSpSrSrdr22x302027 from '../preconfigured/competition-events/svgf/2027/e.svgf.sp.sr.srdr.2.2x30@2027.js'
import eSvgfSpSrSrpe22x902027 from '../preconfigured/competition-events/svgf/2027/e.svgf.sp.sr.srpe.2.2x90@2027.js'
import eSvgfSpSrSrps22x302027 from '../preconfigured/competition-events/svgf/2027/e.svgf.sp.sr.srps.2.2x30@2027.js'
import eSvgfSpSrSrse11802027 from '../preconfigured/competition-events/svgf/2027/e.svgf.sp.sr.srse.1.180@2027.js'
import eSvgfSpSrSrsr44x302027 from '../preconfigured/competition-events/svgf/2027/e.svgf.sp.sr.srsr.4.4x30@2027.js'
import eSvgfSpSrSrss1302027 from '../preconfigured/competition-events/svgf/2027/e.svgf.sp.sr.srss.1.30@2027.js'
import eSvgfSpSrSrtu102027 from '../preconfigured/competition-events/svgf/2027/e.svgf.sp.sr.srtu.1.0@2027.js'
import eSvgfOaSrIsroRh102027 from '../preconfigured/overalls/svgf/2027/e.svgf.oa.sr.isro-rh.1.0@2027.js'
import eSvgfOaXdReaa402027 from '../preconfigured/overalls/svgf/2027/e.svgf.oa.xd.reaa.4.0@2027.js'
import eSvgfOaXdRsaa402027 from '../preconfigured/overalls/svgf/2027/e.svgf.oa.xd.rsaa.4.0@2027.js'

export default {
  id: 'svgf-rh@2027',
  name: 'SvGF Rikshoppet 2027',
  competitionEvents: [
    eSvgfSpSrSrss1302027,
    eSvgfSpSrSrse11802027,
    eSvgfSpSrSrtu102027,
    eSvgfFsSrSrifRh1752027,

    eSvgfSpSrSrps22x302027,
    eSvgfSpSrSrpe22x902027,

    eSvgfSpSrSrsr44x302027,
    eSvgfSpSrSrdr22x302027,
    eSvgfSpDdDdsr44x302027,
    eSvgfSpDdDdss3602027,

    eSvgfFsSrSrpfRh2752027,
    eSvgfFsSrSrtfRh4752027,
    eSvgfFsDdDdsfRh3752027,
    eSvgfFsDdDdpfRh4752027,
  ],
  overalls: [
    eSvgfOaSrIsroRh102027,
    eSvgfOaXdRsaa402027,
    eSvgfOaXdReaa402027,
  ],
  competitionEventModels: [
    ijruSpeed100,
    svgfRhFreestyle2027,
  ],
  overallModels: [
    svgfRhOverall2025,
  ],
} satisfies Ruleset
