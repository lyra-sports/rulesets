import ijruSpeed100 from '../../../../models/competition-events/ijru.speed@1.0.0.js'
import { partiallyConfigureCompetitionEventModel } from '../../../types.js'

export default partiallyConfigureCompetitionEventModel(ijruSpeed100, {
  options: {
    falseSwitches: 0,
    deduction: 5,
    obstructions: true,
  },
  id: 'e.ddc.sp.dd.ddcs.3.30@4.0.0',
  name: 'DDC Speed',
})
