export type Datasets = {
  label: string
  data: (number | null)[]
  keys: number[]
  keyType: string
  backgroundColor?: string | string[]
  borderColor?: string | string[]
  borderDash?: number[]
  borderWidth?: number      // line thickness; MyLineChart defaults to 1
  tension?: number
  tooltipData?: string[]
}

export type GraphStructure = {
  labels: string[]
  datasets: Datasets[]
}
