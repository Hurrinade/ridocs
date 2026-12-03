import { Navigate, Route, Routes } from "react-router";
import PdfToolsLayout from "@/components/layouts/PdfToolsLayout";
import Root from "@/pages/Root";
import Merge from "@/pages/unauthenticated/merge/Merge";
import MergeWord from "@/pages/unauthenticated/merge-word/MergeWord";
import Organize from "@/pages/unauthenticated/organize/Organize";
import PhotoToPdf from "@/pages/unauthenticated/photo-to-pdf/PhotoToPdf";

function App() {
  return (
    <div className="h-svh flex flex-col overflow-hidden">
      <main className="min-w-0 flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
        <Routes>
          <Route path="/" element={<Root />} />
          <Route element={<PdfToolsLayout />}>
            <Route path="/merge" element={<Merge />} />
            <Route path="/merge-word" element={<MergeWord />} />
            <Route path="/organize" element={<Organize />} />
            <Route path="/photo-to-pdf" element={<PhotoToPdf />} />
          </Route>
          <Route path="*" element={<Navigate replace to="/merge" />} />
        </Routes>
      </main>
    </div>
  );
}

export default App;
