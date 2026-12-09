import React from 'react';
import HeatMap from '@uiw/react-heat-map';
import { generateSampleActivityData } from '../../utils/seededRandom';
import { Card } from '../ui/Card';
import styles from './ActivityHeatMap.module.css';

export const ActivityHeatMap = () => {
  // Generate deterministic sample data for the last 52 weeks
  const sampleData = generateSampleActivityData(12345); // Fixed seed for consistency

  // 5-level color scale
  const colors = [
    'var(--color-surface-2)',     // 0
    'rgba(34, 197, 94, 0.3)',     // 1
    'rgba(34, 197, 94, 0.5)',     // 2
    'rgba(34, 197, 94, 0.7)',     // 3-4
    'var(--color-success)',       // 5+
  ];

  const getColor = (count) => {
    if (count === 0) return colors[0];
    if (count === 1) return colors[1];
    if (count === 2) return colors[2];
    if (count <= 4) return colors[3];
    return colors[4];
  };

  const toolTipFormatter = (date, count) => {
    const dateStr = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    return `${count} contribution${count !== 1 ? 's' : ''} on ${dateStr}`;
  };

  return (
    <Card className={styles.card} padding="md">
      <div className={styles.header}>
        <h3 className={styles.title}>Contribution activity</h3>
        <span className={styles.caption}>Sample activity</span>
      </div>
      <div className={styles.heatmap}>
        <HeatMap
          value={sampleData}
          startDate={sampleData[0]?.date}
          endDate={sampleData[sampleData.length - 1]?.date}
          panelColors={colors}
          getColor={getColor}
          toolTip={true}
          toolTipFormatter={toolTipFormatter}
          squareSize={11}
          squareGap={2}
          showMonthLabels
          showWeekLabels
          locale="en"
          className={styles.heatmapGrid}
        />
      </div>
      <div className={styles.legend} aria-label="Activity scale">
        <span className={styles.legendLabel}>Less</span>
        {colors.map((color, index) => (
          <span
            key={index}
            className={styles.legendSquare}
            style={{ backgroundColor: color }}
            aria-hidden="true"
          />
        ))}
        <span className={styles.legendLabel}>More</span>
      </div>
    </Card>
  );
};