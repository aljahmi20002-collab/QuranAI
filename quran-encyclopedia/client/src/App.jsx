import { Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import Home from './pages/Home.jsx';
import Surahs from './pages/Surahs.jsx';
import SurahDetail from './pages/SurahDetail.jsx';
import Reports from './pages/Reports.jsx';
import SearchPage from './pages/SearchPage.jsx';

export default function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/surahs" element={<Surahs />} />
        <Route path="/surahs/:id" element={<SurahDetail />} />
        <Route path="/reports" element={<Reports />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}
