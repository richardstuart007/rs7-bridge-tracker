'use client'

import { Line } from 'react-chartjs-2'
import {
  Chart as ChartJS,
  LineElement,
  PointElement,
  CategoryScale,
  LinearScale,
  Title,
  Tooltip,
  Legend,
  LegendItem
} from 'chart.js'
import { Datasets } from './graph_types'

ChartJS.register(
  LineElement,
  PointElement,
  CategoryScale,
  LinearScale,
  Title,
  Tooltip,
  Legend
)

interface StackDataStructure {
  labels: string[]
  datasets: Datasets[]
}

//----------------------------------------------------------------------------------
//  MyLineChart — a Chart.js multi-series line chart with a line-style legend and
//  optional point-click and legend-click callbacks
//----------------------------------------------------------------------------------
export function MyLineChart({
  LineGraphData,
  GridDisplayX = false,
  GridDisplayY = true,
  xMaxTicksLimit,
  onPointClick,
  onLegendClick
}: {
  LineGraphData: StackDataStructure
  GridDisplayX?: boolean
  GridDisplayY?: boolean
  xMaxTicksLimit?: number
  onPointClick?: (key: number) => void
  onLegendClick?: (datasetIndex: number) => void
}) {
  const defaultBorderColors = [
    'rgba(75, 192, 192, 1)',
    'rgba(54, 162, 235, 1)',
    'rgba(255, 159, 64, 1)',
    'rgba(153, 102, 255, 1)'
  ]

  if (!LineGraphData || !LineGraphData.datasets) {
    return <div className='text-xs text-gray-400'>No data available</div>
  }

  const datasetsWithColors = LineGraphData.datasets.map((dataset, index) => ({
    ...dataset,
    borderColor: dataset.borderColor || defaultBorderColors[index % defaultBorderColors.length],
    backgroundColor: 'transparent',
    borderWidth: dataset.borderWidth ?? 1,
    tension: dataset.tension ?? 0.3,
    pointRadius: 2,
    pointHoverRadius: 6,
    spanGaps: true
  }))

  const modifiedGraphData = { ...LineGraphData, datasets: datasetsWithColors }

  const options = {
    animation: false as const,
    responsive: true,
    maintainAspectRatio: false,
    hover: { mode: 'index' as const, intersect: false, animationDuration: 0 },
    scales: {
      x: { grid: { display: GridDisplayX }, ticks: xMaxTicksLimit ? { maxTicksLimit: xMaxTicksLimit } : {} },
      y: { grid: { display: GridDisplayY }, beginAtZero: false }
    },
    plugins: {
      legend: {
        ...(onLegendClick ? {
          onClick: (_e: any, legendItem: any) => { onLegendClick(legendItem.datasetIndex) }
        } : {}),
        labels: {
          usePointStyle: false,
          generateLabels: (chart: ChartJS): LegendItem[] =>
            chart.data.datasets.map((dataset, i) => ({
              datasetIndex: i,
              text: dataset.label || `Dataset ${i + 1}`,
              fillStyle: dataset.borderColor as string,
              strokeStyle: dataset.borderColor as string,
              hidden: !chart.isDatasetVisible(i),
              lineWidth: 2,
              pointStyle: 'line' as const
            }))
        }
      },
      tooltip: {
        callbacks: {
          label: function (context: any) {
            if (context.raw === null || context.raw === undefined) return undefined
            const label = context.dataset.label || ''
            const value = typeof context.raw === 'number' ? context.raw.toFixed(2) : context.raw
            const tooltipData = context.dataset.tooltipData
            if (tooltipData?.[context.dataIndex]) {
              return [`${label}: ${value}`, tooltipData[context.dataIndex]]
            }
            return `${label}: ${value}`
          }
        }
      }
    },
    onClick: (_event: any, elements: any[]) => {
      if (!onPointClick || elements.length === 0) return
      const { datasetIndex, index } = elements[0]
      const key = modifiedGraphData.datasets[datasetIndex]?.keys?.[index]
      if (key) onPointClick(key)
    },
    ...(onPointClick ? { cursor: 'pointer' } : {})
  }

  return (
    <div className='relative h-full' style={onPointClick ? { cursor: 'pointer' } : {}}>
      <Line data={modifiedGraphData} options={options} />
    </div>
  )
}
