import React from 'react';
import { Outlet } from 'react-router-dom';
import { Navbar } from './Navbar';
import styles from './AppShell.module.css';

export const AppShell = () => {
  return (
    <div className={styles.appShell}>
      <Navbar />
      <main className={styles.main} role="main">
        <div className={styles.container}>
          <Outlet />
        </div>
      </main>
    </div>
  );
};