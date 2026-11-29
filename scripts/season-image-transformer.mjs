import { basename } from "node:path"

const seasonImageTransformer = {
  process(_source, filename) {
    const src = `/assets/background/${basename(filename)}`
    return { code: `module.exports = ${JSON.stringify({ src })}` }
  },
}

export default seasonImageTransformer
