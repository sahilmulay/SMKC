# GeoPresence: Entity-Relationship (ER) Diagram
SMKC Civic Innovation Forum 2026 – Final Stage

```mermaid
erDiagram
    DEPARTMENTS ||--o{ EMPLOYEES : "employs"
    USERS ||--|| EMPLOYEES : "linked_to"
    USERS ||--o{ USER_ROLES : "assigned"
    ROLES ||--o{ USER_ROLES : "groups"
    USERS ||--o{ USER_SESSIONS : "authenticates"
    USERS ||--o{ AUDIT_LOGS : "logs"

    WARDS ||--|{ WARD_BOUNDARY_POINTS : "delimited_by"
    WARDS ||--o{ EMPLOYEE_WARD_ASSIGNMENTS : "designated_to"
    EMPLOYEES ||--o{ EMPLOYEE_WARD_ASSIGNMENTS : "assigned_to"
    WARDS ||--o{ WARD_SUPERVISOR_ASSIGNMENTS : "supervised_by"
    USERS ||--o{ WARD_SUPERVISOR_ASSIGNMENTS : "supervises"

    EMPLOYEES ||--o{ ATTENDANCE : "registers"
    WARDS ||--o{ ATTENDANCE : "stamped_at"
    ATTENDANCE ||--o{ ATTENDANCE_PHOTOS : "authenticated_by"
    ATTENDANCE ||--|| TRACKING_SESSIONS : "initiates"

    TRACKING_SESSIONS ||--o{ LOCATION_HISTORY : "tracks"
    TRACKING_SESSIONS ||--o{ GEOFENCE_EVENTS : "triggers"
    WARDS ||--o{ GEOFENCE_EVENTS : "violates_boundary_of"
    USERS ||--o{ GEOFENCE_EVENTS : "reviewed_by"

    USERS ||--o{ REPORT_JOBS : "requests"

    DEPARTMENTS {
        string id PK
        string code UK
        string name
        int is_active
    }

    WARDS {
        string id PK
        int ward_number UK
        string name
        numeric area_sq_km
        int is_active
    }

    WARD_BOUNDARY_POINTS {
        string id PK
        string ward_id FK
        int sequence_order
        numeric latitude
        numeric longitude
    }

    EMPLOYEES {
        string id PK
        string user_id FK
        string employee_code UK
        string first_name
        string last_name
        string designation
        string department_id FK
        string status
    }

    EMPLOYEE_WARD_ASSIGNMENTS {
        string id PK
        string employee_id FK
        string ward_id FK
        string assigned_by FK
        timestamp effective_from
        timestamp effective_to
        int is_active
    }

    ATTENDANCE {
        string id PK
        string employee_id FK
        string ward_id FK
        string attendance_date UK
        timestamp check_in_time
        numeric check_in_lat
        numeric check_in_lng
        string check_in_status
        timestamp check_out_time
        int total_duty_minutes
        string final_status
    }

    ATTENDANCE_PHOTOS {
        string id PK
        string attendance_id FK
        string photo_type
        string file_path
        string photo_hash
        timestamp capture_timestamp
    }

    TRACKING_SESSIONS {
        string id PK
        string attendance_id FK
        string employee_id FK
        timestamp session_start
        timestamp session_end
        string status
        int total_points
        int violation_count
    }

    LOCATION_HISTORY {
        string id PK
        string tracking_session_id FK
        string employee_id FK
        numeric latitude
        numeric longitude
        numeric accuracy
        timestamp device_timestamp
        timestamp server_receipt_timestamp
        string geofence_status
        int is_mock
    }

    GEOFENCE_EVENTS {
        string id PK
        string tracking_session_id FK
        string employee_id FK
        string ward_id FK
        string event_type
        timestamp event_timestamp
        int resolved
        string reviewed_by FK
    }
```
