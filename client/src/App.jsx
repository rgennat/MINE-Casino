import { Navigate, Route, Routes } from 'react-router-dom';
import Landing from './components/Landing.jsx';
import Room from './components/Room.jsx';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/room/:code" element={<Room />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
