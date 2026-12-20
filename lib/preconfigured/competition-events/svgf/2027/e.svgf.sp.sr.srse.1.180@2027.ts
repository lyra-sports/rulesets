import ijruSpeed100 from '../../../../models/competition-events/ijru.speed@1.0.0.js'
import { partiallyConfigureCompetitionEventModel } from '../../../types.js'

export default partiallyConfigureCompetitionEventModel(ijruSpeed100, {
  options: {
    falseSwitches: 0,
    deduction: 5,
  },
  id: 'e.svgf.sp.sr.srse.1.180@2027',
  name: 'Single Rope Speed Endurance',
})
