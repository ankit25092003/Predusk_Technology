"use client";
import React, { useState, useEffect, useRef } from 'react';

type Document = {
  id: number;
  filename: string;
  file_type: string;
  size: number;
  status: string;
  progress_status: string;
  title: string;
  category: string;
  summary: string;
  keywords: string[];
};

export default function Home() {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [selectedDoc, setSelectedDoc] = useState<Document | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [filter, setFilter] = useState('All');
  
  // Connect to WebSocket on mount
  useEffect(() => {
    fetchDocuments();
    
    // Setup WebSocket
    const ws = new WebSocket(`ws://localhost:8000/ws/progress`);
    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      console.log("WS Update:", data);
      
      setDocuments(prevDocs => {
        return prevDocs.map(doc => {
          if (doc.id === data.document_id) {
            let status = doc.status;
            if (data.status === 'job_started') status = 'Processing';
            if (data.status === 'job_completed') status = 'Completed';
            if (data.status === 'job_failed') status = 'Failed';
            
            return {
              ...doc,
              status,
              progress_status: data.status,
              ...(data.payload || {}) // Merge any extracted data
            };
          }
          return doc;
        });
      });
      
      setSelectedDoc(prev => {
          if (prev && prev.id === data.document_id) {
            let status = prev.status;
            if (data.status === 'job_started') status = 'Processing';
            if (data.status === 'job_completed') status = 'Completed';
            if (data.status === 'job_failed') status = 'Failed';
            
            return {
              ...prev,
              status,
              progress_status: data.status,
              ...(data.payload || {})
            };
          }
          return prev;
      });
    };
    
    return () => {
      ws.close();
    };
  }, []);

  const fetchDocuments = async () => {
    try {
      const res = await fetch('http://localhost:8000/api/documents/');
      const data = await res.json();
      setDocuments(data);
    } catch (e) {
      console.error(e);
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    setIsUploading(true);
    const formData = new FormData();
    for (let i = 0; i < e.target.files.length; i++) {
      formData.append('files', e.target.files[i]);
    }

    try {
      await fetch('http://localhost:8000/api/documents/upload', {
        method: 'POST',
        body: formData,
      });
      await fetchDocuments();
    } catch (e) {
      console.error(e);
    } finally {
      setIsUploading(false);
      e.target.value = '';
    }
  };

  const handleRetry = async (id: number) => {
    try {
      await fetch(`http://localhost:8000/api/documents/${id}/retry`, { method: 'POST' });
      await fetchDocuments();
    } catch (e) {
      console.error(e);
    }
  };

  const handleFinalize = async () => {
    if (!selectedDoc) return;
    try {
      await fetch(`http://localhost:8000/api/documents/${selectedDoc.id}/finalize`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          title: selectedDoc.title,
          category: selectedDoc.category,
          summary: selectedDoc.summary,
          keywords: selectedDoc.keywords
        })
      });
      await fetchDocuments();
      alert('Document finalized!');
    } catch (e) {
      console.error(e);
    }
  };

  const filteredDocs = documents.filter(doc => filter === 'All' || doc.status === filter);

  return (
    <div className="container mx-auto p-4 max-w-6xl">
      <h1 className="text-3xl font-bold mb-8">Async Document Processing</h1>
      
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Left Column: List and Upload */}
        <div className="md:col-span-1 bg-white p-6 rounded shadow">
          <div className="mb-6">
            <label className="block bg-blue-600 text-white text-center py-2 px-4 rounded cursor-pointer hover:bg-blue-700 transition">
              {isUploading ? 'Uploading...' : 'Upload Documents'}
              <input type="file" multiple className="hidden" onChange={handleUpload} disabled={isUploading} />
            </label>
          </div>

          <div className="mb-4">
             <label className="mr-2 font-semibold">Filter:</label>
             <select className="border rounded p-1" value={filter} onChange={e => setFilter(e.target.value)}>
                <option>All</option>
                <option>Queued</option>
                <option>Processing</option>
                <option>Completed</option>
                <option>Failed</option>
             </select>
          </div>

          <div className="space-y-3 max-h-[600px] overflow-y-auto pr-2">
            {filteredDocs.map(doc => (
              <div 
                key={doc.id} 
                onClick={() => setSelectedDoc(doc)}
                className={`p-3 border rounded cursor-pointer hover:bg-gray-50 ${selectedDoc?.id === doc.id ? 'border-blue-500 bg-blue-50' : ''}`}
              >
                <div className="font-medium truncate">{doc.filename}</div>
                <div className="text-sm flex justify-between items-center mt-1">
                  <span className={`px-2 py-0.5 rounded text-xs text-white ${
                    doc.status === 'Completed' ? 'bg-green-500' : 
                    doc.status === 'Failed' ? 'bg-red-500' : 
                    doc.status === 'Processing' ? 'bg-yellow-500' : 'bg-gray-500'
                  }`}>
                    {doc.status}
                  </span>
                  <span className="text-gray-500 text-xs">{doc.progress_status}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right Column: Detail View */}
        <div className="md:col-span-2 bg-white p-6 rounded shadow">
          <div className="flex justify-between items-center mb-6">
             <h2 className="text-2xl font-semibold">Document Details</h2>
             <div>
               <a href="http://localhost:8000/api/documents/export/json" target="_blank" className="mr-2 text-sm bg-gray-200 hover:bg-gray-300 py-1 px-3 rounded">Export JSON</a>
               <a href="http://localhost:8000/api/documents/export/csv" target="_blank" className="text-sm bg-gray-200 hover:bg-gray-300 py-1 px-3 rounded">Export CSV</a>
             </div>
          </div>
          
          {selectedDoc ? (
            <div>
              <div className="grid grid-cols-2 gap-4 mb-6 text-sm">
                 <div><span className="font-semibold">ID:</span> {selectedDoc.id}</div>
                 <div><span className="font-semibold">Filename:</span> {selectedDoc.filename}</div>
                 <div><span className="font-semibold">Status:</span> {selectedDoc.status}</div>
                 <div><span className="font-semibold">Progress:</span> {selectedDoc.progress_status}</div>
              </div>

              {selectedDoc.status === 'Failed' && (
                <button 
                  onClick={() => handleRetry(selectedDoc.id)}
                  className="bg-red-600 text-white py-1 px-4 rounded mb-6"
                >
                  Retry Failed Job
                </button>
              )}

              {selectedDoc.status === 'Completed' && (
                <div className="space-y-4 border-t pt-4">
                  <h3 className="text-lg font-medium">Extracted Data Review & Edit</h3>
                  
                  <div>
                    <label className="block text-sm font-medium mb-1">Title</label>
                    <input 
                      type="text" 
                      className="w-full border rounded p-2" 
                      value={selectedDoc.title || ''} 
                      onChange={e => setSelectedDoc({...selectedDoc, title: e.target.value})}
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-1">Category</label>
                    <input 
                      type="text" 
                      className="w-full border rounded p-2" 
                      value={selectedDoc.category || ''} 
                      onChange={e => setSelectedDoc({...selectedDoc, category: e.target.value})}
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-1">Summary</label>
                    <textarea 
                      className="w-full border rounded p-2 h-24" 
                      value={selectedDoc.summary || ''} 
                      onChange={e => setSelectedDoc({...selectedDoc, summary: e.target.value})}
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-1">Keywords (comma separated)</label>
                    <input 
                      type="text" 
                      className="w-full border rounded p-2" 
                      value={selectedDoc.keywords?.join(', ') || ''} 
                      onChange={e => setSelectedDoc({...selectedDoc, keywords: e.target.value.split(',').map(k => k.trim())})}
                    />
                  </div>

                  <button 
                    onClick={handleFinalize}
                    className="bg-green-600 text-white py-2 px-6 rounded hover:bg-green-700"
                  >
                    Finalize & Save
                  </button>
                </div>
              )}

              {selectedDoc.status === 'Processing' && (
                <div className="text-center py-12">
                  <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
                  <p className="text-gray-600">Processing document... ({selectedDoc.progress_status})</p>
                </div>
              )}
            </div>
          ) : (
            <div className="text-center text-gray-500 py-12">
              Select a document from the list to view details
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
