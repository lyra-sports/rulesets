import svgfRhOverall2025 from '../../../../models/overalls/svgf-rh.overall@2025.js'
import { partiallyConfigureOverallModel } from '../../../types.js'

export default partiallyConfigureOverallModel(svgfRhOverall2025, {
  options: {},
  competitionEventOptions: {
    'e.svgf.sp.sr.srss.1.30@2027': { name: 'Single Rope Speed Sprint' },
    'e.svgf.sp.sr.srse.1.180@2027': { name: 'Single Rope Speed Endurance' },
    'e.svgf.fs.sr.srif-rh.1.75@2027': { name: 'Single Rope Individual Freestyle' },
  },
  id: 'e.svgf.oa.sr.isro-rh.1.0@2027',
  name: 'Individuell Overall',
})
