import csv
import json
import io
from typing import List
from fastapi import APIRouter, Depends, UploadFile, File, HTTPException, BackgroundTasks
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from ..database import get_db
from ..models import Document
from ..schemas import DocumentResponse, DocumentUpdate
from ..worker import process_document

router = APIRouter()

@router.post("/upload", response_model=List[DocumentResponse])
async def upload_documents(files: List[UploadFile] = File(...), db: Session = Depends(get_db)):
    docs = []
    for file in files:
        doc = Document(
            filename=file.filename,
            file_type=file.content_type or "application/octet-stream",
            size=file.size or 0,
            status="Queued",
            progress_status="job_queued"
        )
        db.add(doc)
        db.commit()
        db.refresh(doc)
        
        # Dispatch Celery task
        task = process_document.delay(doc.id)
        doc.task_id = task.id
        db.commit()
        db.refresh(doc)
        
        docs.append(doc)
    return docs

@router.get("/", response_model=List[DocumentResponse])
def list_documents(db: Session = Depends(get_db)):
    return db.query(Document).order_by(Document.created_at.desc()).all()

@router.get("/{document_id}", response_model=DocumentResponse)
def get_document(document_id: int, db: Session = Depends(get_db)):
    doc = db.query(Document).filter(Document.id == document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    return doc

@router.post("/{document_id}/retry", response_model=DocumentResponse)
def retry_document(document_id: int, db: Session = Depends(get_db)):
    doc = db.query(Document).filter(Document.id == document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    
    if doc.status not in ["Failed", "Completed"]:
        raise HTTPException(status_code=400, detail="Can only retry Failed or Completed jobs")
        
    doc.status = "Queued"
    doc.progress_status = "job_queued"
    
    task = process_document.delay(doc.id)
    doc.task_id = task.id
    db.commit()
    db.refresh(doc)
    return doc

@router.put("/{document_id}/finalize", response_model=DocumentResponse)
def finalize_document(document_id: int, document_update: DocumentUpdate, db: Session = Depends(get_db)):
    doc = db.query(Document).filter(Document.id == document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    
    if document_update.title is not None:
        doc.title = document_update.title
    if document_update.category is not None:
        doc.category = document_update.category
    if document_update.summary is not None:
        doc.summary = document_update.summary
    if document_update.keywords is not None:
        doc.keywords = document_update.keywords
        
    db.commit()
    db.refresh(doc)
    return doc

@router.get("/export/json")
def export_json(db: Session = Depends(get_db)):
    docs = db.query(Document).filter(Document.status == "Completed").all()
    data = [
        {
            "id": doc.id,
            "filename": doc.filename,
            "title": doc.title,
            "category": doc.category,
            "summary": doc.summary,
            "keywords": doc.keywords
        }
        for doc in docs
    ]
    return StreamingResponse(
        io.StringIO(json.dumps(data, indent=2)),
        media_type="application/json",
        headers={"Content-Disposition": "attachment; filename=documents.json"}
    )

@router.get("/export/csv")
def export_csv(db: Session = Depends(get_db)):
    docs = db.query(Document).filter(Document.status == "Completed").all()
    
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["ID", "Filename", "Title", "Category", "Summary", "Keywords"])
    
    for doc in docs:
        writer.writerow([
            doc.id,
            doc.filename,
            doc.title or "",
            doc.category or "",
            doc.summary or "",
            ",".join(doc.keywords) if doc.keywords else ""
        ])
    
    output.seek(0)
    return StreamingResponse(
        output,
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=documents.csv"}
    )
