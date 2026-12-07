import { award } from "./documents/award"
import { client } from "./documents/client"
import { department } from "./documents/department"
import { labProject } from "./documents/labProject"
import { openPosition } from "./documents/openPosition"
import { person } from "./documents/person"
import { post } from "./documents/post"
import { postCategory } from "./documents/postCategory"
import { project } from "./documents/project"
import { projectCategory } from "./documents/projectCategory"
import { testimonial } from "./documents/testimonial"
import { value } from "./documents/value"
import { codeBlock } from "./objects/codeBlock"
import { codeSandbox } from "./objects/codeSandbox"
import { gridGallery } from "./objects/gridGallery"
import { interactiveEmbed } from "./objects/interactiveEmbed"
import { quoteWithAuthor } from "./objects/quoteWithAuthor"
import { showcaseItem } from "./objects/showcaseItem"
import { sideNote } from "./objects/sideNote"
import { socialNetwork } from "./objects/socialNetwork"
import { tweetEmbed } from "./objects/tweetEmbed"
import { videoEmbed } from "./objects/videoEmbed"
import { companyInfo } from "./singletons/companyInfo"
import { faqPage } from "./singletons/faqPage"
import { homepage } from "./singletons/homepage"
import { inspectablesConfig } from "./singletons/inspectablesConfig"
import { peoplePage } from "./singletons/peoplePage"
import { physicsConfig } from "./singletons/physicsConfig"
import { scenesConfig } from "./singletons/scenesConfig"
import { servicesPage } from "./singletons/servicesPage"
import { showcasePage } from "./singletons/showcasePage"
import { threeDAssets } from "./singletons/threeDAssets"

export const schemaTypes = [
  // Document types
  award,
  client,
  department,
  labProject,
  openPosition,
  person,
  post,
  postCategory,
  project,
  projectCategory,
  testimonial,
  value,

  // Singleton types
  companyInfo,
  faqPage,
  homepage,
  inspectablesConfig,
  peoplePage,
  physicsConfig,
  scenesConfig,
  servicesPage,
  showcasePage,
  threeDAssets,

  // Object types
  codeBlock,
  codeSandbox,
  gridGallery,
  interactiveEmbed,
  quoteWithAuthor,
  showcaseItem,
  sideNote,
  socialNetwork,
  tweetEmbed,
  videoEmbed
]
