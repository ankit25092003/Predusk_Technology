import time
import json
import redis
from celery import Celery
from sqlalchemy.orm import Session
from .database import engine, SessionLocal
from .models import Document
from .config import settings

celery_app = Celery(
    "worker",
    broker=settings.CELERY_BROKER_URL,
    backend=settings.CELERY_RESULT_BACKEND
)

redis_client = redis.Redis.from_url(settings.REDIS_URL)

def publish_progress(task_id: str, document_id: int, status: str, message: str, payload: dict = None):
    event = {
        "task_id": task_id,
        "document_id": document_id,
        "status": status,
        "message": message,
        "payload": payload or {}
    }
    redis_client.publish(f"progress:{document_id}", json.dumps(event))
    redis_client.publish(f"progress_global", json.dumps(event))

@celery_app.task(bind=True)
def process_document(self, document_id: int):
    task_id = self.request.id
    
    db = SessionLocal()
    doc = db.query(Document).filter(Document.id == document_id).first()
    
    if not doc:
        db.close()
        return {"error": "Document not found"}

    try:
        # Job Started
        doc.status = "Processing"
        doc.progress_status = "job_started"
        db.commit()
        publish_progress(task_id, document_id, "job_started", "Job started")
        time.sleep(2)

        # Parsing Started
        doc.progress_status = "document_parsing_started"
        db.commit()
        publish_progress(task_id, document_id, "document_parsing_started", "Parsing started")
        time.sleep(3)

        # Parsing Completed
        doc.progress_status = "document_parsing_completed"
        db.commit()
        publish_progress(task_id, document_id, "document_parsing_completed", "Parsing completed")
        time.sleep(1)

        # Extraction Started
        doc.progress_status = "field_extraction_started"
        db.commit()
        publish_progress(task_id, document_id, "field_extraction_started", "Extraction started")
        time.sleep(4)

        # Extraction Completed
        extracted_data = {
            "title": f"Extracted Title for {doc.filename}",
            "category": "Invoice" if "invoice" in doc.filename.lower() else "Report",
            "summary": "This is an auto-generated summary from the asynchronous worker.",
            "keywords": ["finance", "report", doc.file_type]
        }
        doc.title = extracted_data["title"]
        doc.category = extracted_data["category"]
        doc.summary = extracted_data["summary"]
        doc.keywords = extracted_data["keywords"]
        doc.progress_status = "field_extraction_completed"
        db.commit()
        publish_progress(task_id, document_id, "field_extraction_completed", "Extraction completed", extracted_data)
        time.sleep(1)

        # Job Completed
        doc.status = "Completed"
        doc.progress_status = "job_completed"
        db.commit()
        publish_progress(task_id, document_id, "job_completed", "Job completed successfully")

        return {"status": "success", "document_id": document_id}

    except Exception as e:
        db.rollback()
        doc.status = "Failed"
        doc.progress_status = "job_failed"
        db.commit()
        publish_progress(task_id, document_id, "job_failed", f"Job failed: {str(e)}")
        raise e
    finally:
        db.close()
