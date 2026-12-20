import ijruSpeed100 from '../../../../models/competition-events/ijru.speed@1.0.0.js'
import { partiallyConfigureCompetitionEventModel } from '../../../types.js'

export default partiallyConfigureCompetitionEventModel(ijruSpeed100, {
  options: {
    falseSwitches: 1,
    deduction: 5,
  },
  id: 'e.svgf.sp.sr.srpe.2.2x90@2027',
  name: 'Single Rope Pair Speed Endurance',
})
