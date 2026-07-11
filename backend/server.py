from fastapi import FastAPI, APIRouter, HTTPException, Header, Depends
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import secrets
import math
import asyncio
import httpx
import jwt
import bcrypt
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional, Literal
import uuid
from datetime import datetime, timedelta, timezone

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

JWT_SECRET = os.environ.get('JWT_SECRET', 'ridego-dev-secret-key')
JWT_ALG = 'HS256'

logging.basicConfig(level=logging.INFO, format='%(asctime)s %(levelname)s %(message)s')
logger = logging.getLogger("ridego")

app = FastAPI(title="RideGo API")
api = APIRouter(prefix="/api")

# ----------------------- Helpers -----------------------
def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).isoformat()


def make_token(user_id: str) -> str:
    payload = {"sub": user_id, "exp": now_utc() + timedelta(days=30)}
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALG)


def hash_password(password: str) -> str:
    pwd_bytes = password.encode('utf-8')
    salt = bcrypt.gensalt()
    hashed = bcrypt.hashpw(pwd_bytes, salt)
    return hashed.decode('utf-8')


def verify_password(password: str, hashed: str) -> bool:
    pwd_bytes = password.encode('utf-8')
    hashed_bytes = hashed.encode('utf-8')
    try:
        return bcrypt.checkpw(pwd_bytes, hashed_bytes)
    except Exception:
        return False


def generateOTP() -> str:
    return "".join(secrets.choice("0123456789") for _ in range(6))


async def sendOTP(email: str, otp: str):
    email_user = os.environ.get("EMAIL_USER")
    email_pass = os.environ.get("EMAIL_PASS")
    if not email_user or not email_pass:
        logger.warning(f"EMAIL_USER/EMAIL_PASS not configured. Logging OTP for {email}: {otp}")
        return
    
    msg = MIMEMultipart()
    msg['From'] = email_user
    msg['To'] = email
    msg['Subject'] = "RideGo OTP Verification Code"
    
    body = f"Your RideGo verification code is: {otp}\nIt expires in 5 minutes."
    msg.attach(MIMEText(body, 'plain'))
    
    def _send():
        try:
            server = smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=10)
            server.login(email_user, email_pass)
            server.sendmail(email_user, email, msg.as_string())
            server.quit()
            logger.info(f"Email sent via SSL to {email}")
        except Exception as e_ssl:
            logger.warning(f"SSL failed, trying TLS on 587: {e_ssl}")
            try:
                server = smtplib.SMTP("smtp.gmail.com", 587, timeout=10)
                server.starttls()
                server.login(email_user, email_pass)
                server.sendmail(email_user, email, msg.as_string())
                server.quit()
                logger.info(f"Email sent via TLS to {email}")
            except Exception as e:
                logger.error(f"SMTP send failed for {email}: {e}")
                raise e

    await asyncio.to_thread(_send)


async def verifyOTP(email: str, otp_code: str) -> bool:
    email = email.lower().strip()
    rec = await db.otps.find_one({"email": email})
    if not rec:
        raise HTTPException(400, "OTP not found")
    if rec.get("attempts", 0) >= 5:
        raise HTTPException(400, "Too many attempts")
    if datetime.fromisoformat(rec["expires_at"]) < now_utc():
        raise HTTPException(400, "OTP expired")
    if rec["otp"] != otp_code:
        await db.otps.update_one({"_id": rec["_id"]}, {"$inc": {"attempts": 1}})
        return False
    await db.otps.delete_one({"_id": rec["_id"]})
    return True


def haversine_km(lat1, lon1, lat2, lon2) -> float:
    R = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = math.sin(dlat / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dlon / 2) ** 2
    return 2 * R * math.asin(math.sqrt(a))


async def get_user(authorization: Optional[str] = Header(None)) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Missing token")
    token = authorization.split(" ", 1)[1]
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALG])
    except Exception:
        raise HTTPException(401, "Invalid token")
    user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0})
    if not user:
        raise HTTPException(401, "User not found")
    if not user.get("active", True):
        raise HTTPException(401, "Account not activated")
    return user


# ----------------------- Models -----------------------
class OtpRequest(BaseModel):
    email: EmailStr


class OtpVerify(BaseModel):
    email: EmailStr
    otp: str
    name: Optional[str] = None
    role: Optional[Literal["passenger", "driver"]] = "passenger"


class RegisterRequest(BaseModel):
    name: str = Field(..., min_length=1)
    email: EmailStr
    phone: str = Field(..., min_length=10)
    password: str = Field(..., min_length=6)
    role: Literal["passenger", "driver"] = "passenger"


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class ProfileUpdate(BaseModel):
    name: Optional[str] = None
    role: Optional[Literal["passenger", "driver"]] = None
    phone: Optional[str] = None
    emergency_contact: Optional[str] = None
    vehicle_make: Optional[str] = None
    vehicle_plate: Optional[str] = None
    vehicle_category: Optional[str] = None


class RideEstimateRequest(BaseModel):
    pickup_lat: float
    pickup_lng: float
    drop_lat: float
    drop_lng: float


class RideBookRequest(BaseModel):
    pickup_lat: float
    pickup_lng: float
    pickup_address: str
    drop_lat: float
    drop_lng: float
    drop_address: str
    category: str
    payment_method: str = "cash"


class LocationUpdate(BaseModel):
    lat: float
    lng: float


class SosTrigger(BaseModel):
    ride_id: Optional[str] = None
    lat: float
    lng: float
    message: Optional[str] = None


class PushTokenRegister(BaseModel):
    token: str
    platform: str


class PaymentCreateOrder(BaseModel):
    ride_id: str
    amount: float


# ----------------------- Pricing -----------------------
CATEGORIES = {
    "bike": {"label": "Bike", "base": 50, "per_km": 8, "per_min": 1, "eta_min": 2, "seats": 1, "emoji": "🛵"},
    "auto": {"label": "Auto", "base": 50, "per_km": 10, "per_min": 1.5, "eta_min": 3, "seats": 3, "emoji": "🛺"},
    "mini": {"label": "Mini", "base": 50, "per_km": 12, "per_min": 2, "eta_min": 4, "seats": 4, "emoji": "🚗"},
    "sedan": {"label": "Sedan", "base": 50, "per_km": 15, "per_min": 2.5, "eta_min": 5, "seats": 4, "emoji": "🚙"},
    "suv": {"label": "SUV", "base": 50, "per_km": 18, "per_min": 3, "eta_min": 6, "seats": 6, "emoji": "🚐"},
}


def quote(cat: str, km: float, duration_min: float) -> dict:
    c = CATEGORIES[cat]
    fare = round(c["base"] + (km * c["per_km"]) + (duration_min * c["per_min"]))
    return {
        "category": cat,
        "label": c["label"],
        "emoji": c["emoji"],
        "seats": c["seats"],
        "eta_min": c["eta_min"],
        "fare": fare,
        "currency": "INR",
        "base_fare": c["base"],
        "distance_rate": c["per_km"],
        "time_rate": c["per_min"]
    }


# ----------------------- Auth -----------------------
@api.post("/auth/register")
async def register(body: RegisterRequest):
    email = body.email.lower().strip()
    phone = body.phone.strip()
    
    # Prevent duplicate accounts
    existing_user = await db.users.find_one({"$or": [{"email": email}, {"phone": phone}]})
    if existing_user:
        if not existing_user.get("active", True):
            # User exists but is not active; allow re-registration details and send new OTP
            password_hash = hash_password(body.password)
            await db.users.update_one(
                {"id": existing_user["id"]},
                {"$set": {
                    "name": body.name,
                    "phone": phone,
                    "password_hash": password_hash,
                    "role": body.role,
                    "created_at": iso(now_utc())
                }}
            )
            otp = generateOTP()
            await db.otps.delete_many({"email": email})
            await db.otps.insert_one({
                "email": email, "otp": otp,
                "expires_at": iso(now_utc() + timedelta(minutes=5)),
                "attempts": 0, "created_at": iso(now_utc()),
            })
            await sendOTP(email, otp)
            return {"ok": True, "message": "Verification code sent to email.", "dev_otp": otp}
        else:
            raise HTTPException(400, "User with this email or phone already exists")

    # Hash the password
    password_hash = hash_password(body.password)
    
    # Create the user but with active: false
    user = {
        "id": str(uuid.uuid4()),
        "email": email,
        "name": body.name,
        "role": body.role,
        "phone": phone,
        "password_hash": password_hash,
        "active": False,
        "emergency_contact": "112",
        "wallet_balance": 500.0,
        "rating": 5.0,
        "online": False,
        "vehicle_make": "Honda City" if body.role == "driver" else None,
        "vehicle_plate": "KA01HE1234" if body.role == "driver" else None,
        "vehicle_category": "sedan" if body.role == "driver" else None,
        "current_lat": 12.9716,
        "current_lng": 77.5946,
        "created_at": iso(now_utc()),
    }
    
    await db.users.insert_one(user.copy())
    
    # Generate and send OTP
    otp = generateOTP()
    await db.otps.delete_many({"email": email})
    await db.otps.insert_one({
        "email": email, "otp": otp,
        "expires_at": iso(now_utc() + timedelta(minutes=5)),
        "attempts": 0, "created_at": iso(now_utc()),
    })
    
    await sendOTP(email, otp)
    
    return {"ok": True, "message": "Registration successful. Verification code sent.", "dev_otp": otp}


@api.post("/auth/login")
async def login(body: LoginRequest):
    email = body.email.lower().strip()
    user = await db.users.find_one({"email": email})
    if not user:
        raise HTTPException(400, "Invalid email or password")
    
    # Check if user is active
    if not user.get("active", True):
        # Resend OTP
        otp = generateOTP()
        await db.otps.delete_many({"email": email})
        await db.otps.insert_one({
            "email": email, "otp": otp,
            "expires_at": iso(now_utc() + timedelta(minutes=5)),
            "attempts": 0, "created_at": iso(now_utc()),
        })
        await sendOTP(email, otp)
        return {
            "requires_verification": True,
            "email": email,
            "dev_otp": otp,
            "message": "Account not activated. Verification code sent to email."
        }
        
    password_hash = user.get("password_hash")
    if not password_hash:
        raise HTTPException(400, "This account does not have password authentication set up")
        
    if not verify_password(body.password, password_hash):
        raise HTTPException(400, "Invalid email or password")
        
    user_data = user.copy()
    user_data.pop("_id", None)
    user_data.pop("password_hash", None)
    
    return {"token": make_token(user["id"]), "user": user_data}


@api.post("/auth/request-otp")
async def request_otp(body: OtpRequest):
    email = body.email.lower().strip()
    code = generateOTP()
    await db.otps.delete_many({"email": email})
    await db.otps.insert_one({
        "email": email, "otp": code,
        "expires_at": iso(now_utc() + timedelta(minutes=5)),
        "attempts": 0, "created_at": iso(now_utc()),
    })
    logger.info(f"OTP for {email}: {code}")
    await sendOTP(email, code)
    return {"ok": True, "dev_otp": code, "message": "OTP sent."}


@api.post("/auth/verify-otp")
async def verify_otp(body: OtpVerify):
    email = body.email.lower().strip()
    success = await verifyOTP(email, body.otp)
    if not success:
        raise HTTPException(400, "Invalid OTP")
        
    await db.users.update_one({"email": email}, {"$set": {"active": True}})
    
    user = await db.users.find_one({"email": email}, {"_id": 0, "password_hash": 0})
    if not user:
        raise HTTPException(404, "User not found")
        
    return {"token": make_token(user["id"]), "user": user}


@api.get("/auth/me")
async def me(user=Depends(get_user)):
    return user


@api.patch("/auth/me")
async def update_me(body: ProfileUpdate, user=Depends(get_user)):
    upd = {k: v for k, v in body.model_dump().items() if v is not None}
    if upd:
        await db.users.update_one({"id": user["id"]}, {"$set": upd})
    fresh = await db.users.find_one({"id": user["id"]}, {"_id": 0, "password_hash": 0})
    return fresh


# ----------------------- Drivers -----------------------
@api.post("/drivers/seed")
async def seed_drivers():
    """Idempotent seed of demo drivers around Bengaluru city centre."""
    base_lat, base_lng = 12.9716, 77.5946
    demos = [
        ("Rajesh K.", "sedan", "Honda City", "KA01HE1234", 0.012, -0.008, 4.9),
        ("Anita S.", "mini", "Maruti Swift", "KA05AB5678", -0.010, 0.014, 4.8),
        ("Vikram P.", "suv", "Toyota Innova", "KA03CD9012", 0.018, 0.011, 4.7),
        ("Sunil M.", "auto", "Bajaj RE", "KA02AU3344", -0.006, -0.012, 4.6),
        ("Priya R.", "bike", "Honda Activa", "KA04BK7788", 0.008, 0.020, 5.0),
        ("Amit T.", "sedan", "Hyundai Verna", "KA06SE9900", -0.020, -0.005, 4.9),
    ]
    out = []
    for name, cat, make, plate, dlat, dlng, rating in demos:
        email = name.lower().replace(" ", "").replace(".", "") + "@ridego.demo"
        existing = await db.users.find_one({"email": email}, {"_id": 0})
        doc = {
            "id": existing["id"] if existing else str(uuid.uuid4()),
            "email": email, "name": name, "role": "driver",
            "phone": "+91-9000000000", "wallet_balance": 0.0,
            "rating": rating, "online": True,
            "vehicle_make": make, "vehicle_plate": plate, "vehicle_category": cat,
            "current_lat": base_lat + dlat, "current_lng": base_lng + dlng,
            "emergency_contact": "112",
            "active": True,
            "created_at": iso(now_utc()),
        }
        await db.users.update_one({"email": email}, {"$set": doc}, upsert=True)
        out.append(doc)
    return {"seeded": len(out), "drivers": out}


@api.get("/drivers/nearby")
async def drivers_nearby(lat: float, lng: float, radius_km: float = 5.0):
    cursor = db.users.find({"role": "driver", "online": True}, {"_id": 0})
    drivers = []
    async for d in cursor:
        if d.get("current_lat") is None:
            continue
        dist = haversine_km(lat, lng, d["current_lat"], d["current_lng"])
        if dist <= radius_km:
            d["distance_km"] = round(dist, 2)
            drivers.append(d)
    drivers.sort(key=lambda x: x["distance_km"])
    return drivers


@api.post("/drivers/online")
async def driver_online(body: LocationUpdate, user=Depends(get_user)):
    await db.users.update_one({"id": user["id"]},
                              {"$set": {"online": True, "current_lat": body.lat, "current_lng": body.lng}})
    return {"online": True}


@api.post("/drivers/offline")
async def driver_offline(user=Depends(get_user)):
    await db.users.update_one({"id": user["id"]}, {"$set": {"online": False}})
    return {"online": False}


@api.post("/drivers/location")
async def driver_location(body: LocationUpdate, user=Depends(get_user)):
    await db.users.update_one({"id": user["id"]},
                              {"$set": {"current_lat": body.lat, "current_lng": body.lng}})
    return {"ok": True}


@api.get("/drivers/earnings")
async def driver_earnings(user=Depends(get_user)):
    if user["role"] != "driver":
        raise HTTPException(403, "Driver only")
    rides = await db.rides.find({"driver_id": user["id"], "status": "completed"}, {"_id": 0}).to_list(500)
    today = now_utc().date().isoformat()
    today_total = sum(r["fare"] for r in rides if r.get("completed_at", "").startswith(today))
    week_total = sum(r["fare"] for r in rides[-30:])
    return {
        "today": round(today_total, 2),
        "week": round(week_total, 2),
        "all_time": round(sum(r["fare"] for r in rides), 2),
        "trip_count_today": sum(1 for r in rides if r.get("completed_at", "").startswith(today)),
        "rating": user.get("rating", 5.0),
        "rides": rides[-10:],
    }


# ----------------------- Maps proxy: Nominatim & OSRM -----------------------
HEADERS = {"User-Agent": "RideGoApp/1.0 (demo)"}


@api.get("/maps/search")
async def maps_search(q: str, limit: int = 5):
    url = "https://nominatim.openstreetmap.org/search"
    params = {"q": q, "format": "json", "limit": limit, "addressdetails": 1}
    try:
        async with httpx.AsyncClient(timeout=8) as c:
            r = await c.get(url, params=params, headers=HEADERS)
            data = r.json()
    except Exception as e:
        logger.warning(f"Nominatim failed: {e}")
        return []
    return [{
        "name": i.get("display_name", "").split(",")[0],
        "address": i.get("display_name", ""),
        "lat": float(i["lat"]), "lng": float(i["lon"]),
    } for i in data]


@api.get("/maps/reverse")
async def maps_reverse(lat: float, lng: float):
    url = "https://nominatim.openstreetmap.org/reverse"
    params = {"lat": lat, "lon": lng, "format": "json"}
    try:
        async with httpx.AsyncClient(timeout=8) as c:
            r = await c.get(url, params=params, headers=HEADERS)
            d = r.json()
        return {"address": d.get("display_name", f"{lat:.4f}, {lng:.4f}"),
                "name": (d.get("name") or d.get("display_name", "").split(",")[0])}
    except Exception:
        return {"address": f"{lat:.4f}, {lng:.4f}", "name": "Pinned location"}


@api.get("/maps/route")
async def maps_route(pickup_lat: float, pickup_lng: float, drop_lat: float, drop_lng: float):
    """Calls OSRM public for route. Raises exception if unavailable."""
    url = f"https://router.project-osrm.org/route/v1/driving/{pickup_lng},{pickup_lat};{drop_lng},{drop_lat}"
    params = {"overview": "full", "geometries": "geojson"}
    try:
        async with httpx.AsyncClient(timeout=8) as c:
            r = await c.get(url, params=params)
            d = r.json()
        if d.get("routes"):
            rt = d["routes"][0]
            return {
                "distance_km": round(rt["distance"] / 1000.0, 2),
                "duration_min": round(rt["duration"] / 60.0, 1),
                "geometry": rt["geometry"]["coordinates"],
            }
        else:
            raise HTTPException(status_code=502, detail="Invalid response from routing service")
    except Exception as e:
        logger.error(f"OSRM failed: {e}")
        raise HTTPException(status_code=503, detail="Routing service unavailable")


# ----------------------- Rides -----------------------
@api.get("/rides/categories")
async def categories():
    return [{"id": k, **v} for k, v in CATEGORIES.items()]


@api.post("/rides/estimate")
async def estimate(body: RideEstimateRequest):
    route = await maps_route(body.pickup_lat, body.pickup_lng, body.drop_lat, body.drop_lng)
    km = route["distance_km"]
    duration_min = route["duration_min"]
    quotes = [quote(c, km, duration_min) for c in CATEGORIES.keys()]
    return {"distance_km": km, "duration_min": duration_min,
            "geometry": route["geometry"], "quotes": quotes}


async def _find_driver(cat: str, lat: float, lng: float) -> Optional[dict]:
    cursor = db.users.find({"role": "driver", "online": True, "vehicle_category": cat}, {"_id": 0})
    best = None
    best_d = 1e9
    async for d in cursor:
        if d.get("current_lat") is None:
            continue
        dist = haversine_km(lat, lng, d["current_lat"], d["current_lng"])
        if dist < best_d:
            best_d = dist
            best = d
    return best


@api.post("/rides/book")
async def book_ride(body: RideBookRequest, user=Depends(get_user)):
    if body.category not in CATEGORIES:
        raise HTTPException(400, "Bad category")
    route = await maps_route(body.pickup_lat, body.pickup_lng, body.drop_lat, body.drop_lng)
    q = quote(body.category, route["distance_km"], route["duration_min"])
    driver = await _find_driver(body.category, body.pickup_lat, body.pickup_lng)
    ride = {
        "id": str(uuid.uuid4()),
        "passenger_id": user["id"],
        "passenger_name": user["name"],
        "driver_id": driver["id"] if driver else None,
        "driver_name": driver["name"] if driver else None,
        "driver_phone": driver.get("phone") if driver else None,
        "driver_vehicle_make": driver.get("vehicle_make") if driver else None,
        "driver_vehicle_plate": driver.get("vehicle_plate") if driver else None,
        "driver_rating": driver.get("rating") if driver else None,
        "driver_lat": driver["current_lat"] if driver else None,
        "driver_lng": driver["current_lng"] if driver else None,
        "pickup_lat": body.pickup_lat, "pickup_lng": body.pickup_lng,
        "pickup_address": body.pickup_address,
        "drop_lat": body.drop_lat, "drop_lng": body.drop_lng,
        "drop_address": body.drop_address,
        "category": body.category, "fare": q["fare"], "currency": "INR",
        "distance_km": route["distance_km"], "duration_min": route["duration_min"],
        "geometry": route["geometry"],
        "payment_method": body.payment_method,
        "payment_status": "pending",
        "status": "requested" if driver else "no_driver",
        "created_at": iso(now_utc()),
        "accepted_at": None, "arrived_at": None, "started_at": None,
        "completed_at": None, "cancelled_at": None, "rating": None,
    }
    await db.rides.insert_one(ride.copy())
    ride.pop("_id", None)
    return ride


@api.get("/rides/{ride_id}")
async def get_ride(ride_id: str, user=Depends(get_user)):
    r = await db.rides.find_one({"id": ride_id}, {"_id": 0})
    if not r:
        raise HTTPException(404, "Not found")
    if r.get("driver_id"):
        d = await db.users.find_one({"id": r["driver_id"]}, {"_id": 0})
        if d:
            r["driver_lat"] = d.get("current_lat")
            r["driver_lng"] = d.get("current_lng")
    return r


@api.get("/rides/history/me")
async def my_rides(user=Depends(get_user)):
    field = "passenger_id" if user["role"] == "passenger" else "driver_id"
    rides = await db.rides.find({field: user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(100)
    return rides


@api.get("/rides/driver/pending")
async def driver_pending(user=Depends(get_user)):
    """Open ride request offered to this driver."""
    if user["role"] != "driver":
        return []
    rides = await db.rides.find(
        {"driver_id": user["id"], "status": "requested"}, {"_id": 0}
    ).sort("created_at", -1).to_list(5)
    return rides


async def _advance_ride(ride_id: str, status: str, extra_field: str):
    upd = {"status": status, extra_field: iso(now_utc())}
    await db.rides.update_one({"id": ride_id}, {"$set": upd})


@api.post("/rides/{ride_id}/accept")
async def accept_ride(ride_id: str, user=Depends(get_user)):
    r = await db.rides.find_one({"id": ride_id})
    if not r:
        raise HTTPException(404, "Not found")
    if r["driver_id"] != user["id"]:
        raise HTTPException(403, "Not your ride")
    await _advance_ride(ride_id, "accepted", "accepted_at")
    return await db.rides.find_one({"id": ride_id}, {"_id": 0})


@api.post("/rides/{ride_id}/arrive")
async def arrive_ride(ride_id: str, user=Depends(get_user)):
    await _advance_ride(ride_id, "arrived", "arrived_at")
    return await db.rides.find_one({"id": ride_id}, {"_id": 0})


@api.post("/rides/{ride_id}/start")
async def start_ride(ride_id: str, user=Depends(get_user)):
    await _advance_ride(ride_id, "in_progress", "started_at")
    return await db.rides.find_one({"id": ride_id}, {"_id": 0})


@api.post("/rides/{ride_id}/complete")
async def complete_ride(ride_id: str, user=Depends(get_user)):
    r = await db.rides.find_one({"id": ride_id})
    if not r:
        raise HTTPException(404, "Not found")
    await _advance_ride(ride_id, "completed", "completed_at")
    await db.rides.update_one({"id": ride_id}, {"$set": {"payment_status": "paid"}})
    if r.get("payment_method") == "wallet":
        await db.users.update_one({"id": r["passenger_id"]}, {"$inc": {"wallet_balance": -r["fare"]}})
    return await db.rides.find_one({"id": ride_id}, {"_id": 0})


@api.post("/rides/{ride_id}/cancel")
async def cancel_ride(ride_id: str, user=Depends(get_user)):
    await _advance_ride(ride_id, "cancelled", "cancelled_at")
    return await db.rides.find_one({"id": ride_id}, {"_id": 0})


class RateRequest(BaseModel):
    rating: int


@api.post("/rides/{ride_id}/rate")
async def rate_ride(ride_id: str, body: RateRequest, user=Depends(get_user)):
    await db.rides.update_one({"id": ride_id}, {"$set": {"rating": body.rating}})
    return {"ok": True}


# ----------------------- SOS -----------------------
@api.post("/sos/trigger")
async def sos_trigger(body: SosTrigger, user=Depends(get_user)):
    ev = {
        "id": str(uuid.uuid4()), "user_id": user["id"], "user_name": user["name"],
        "ride_id": body.ride_id, "lat": body.lat, "lng": body.lng,
        "message": body.message, "emergency_contact": user.get("emergency_contact", "112"),
        "created_at": iso(now_utc()),
    }
    await db.sos_events.insert_one(ev.copy())
    ev.pop("_id", None)
    logger.warning(f"SOS by {user['name']} at {body.lat},{body.lng}")
    return ev


# ----------------------- Wallet / Payments -----------------------
@api.get("/wallet/balance")
async def wallet_balance(user=Depends(get_user)):
    u = await db.users.find_one({"id": user["id"]}, {"_id": 0})
    return {"balance": u.get("wallet_balance", 0.0), "currency": "INR"}


@api.post("/payments/create-order")
async def create_order(body: PaymentCreateOrder, user=Depends(get_user)):
    key_id = os.environ.get("RAZORPAY_KEY_ID")
    order_id = f"order_mock_{uuid.uuid4().hex[:16]}"
    await db.payments.insert_one({
        "order_id": order_id, "ride_id": body.ride_id, "user_id": user["id"],
        "amount": body.amount, "currency": "INR", "status": "created",
        "created_at": iso(now_utc()),
    })
    return {"order_id": order_id, "amount": body.amount, "currency": "INR",
            "key_id": key_id or "rzp_test_mock", "is_mock": key_id is None}


class WalletTopup(BaseModel):
    amount: float


@api.post("/wallet/topup")
async def wallet_topup(body: WalletTopup, user=Depends(get_user)):
    await db.users.update_one({"id": user["id"]}, {"$inc": {"wallet_balance": body.amount}})
    u = await db.users.find_one({"id": user["id"]}, {"_id": 0})
    return {"balance": u.get("wallet_balance", 0.0)}


# ----------------------- Push -----------------------
@api.post("/push/register-token")
async def register_push(body: PushTokenRegister, user=Depends(get_user)):
    await db.push_tokens.update_one(
        {"user_id": user["id"], "token": body.token},
        {"$set": {"user_id": user["id"], "token": body.token, "platform": body.platform,
                  "updated_at": iso(now_utc())}},
        upsert=True,
    )
    return {"ok": True}


# ----------------------- Driver simulation -----------------------
async def simulate_driver_movement():
    while True:
        try:
            rides = await db.rides.find({"status": {"$in": ["accepted", "arrived", "in_progress"]}},
                                        {"_id": 0}).to_list(200)
            for r in rides:
                if not r.get("driver_id"):
                    continue
                d = await db.users.find_one({"id": r["driver_id"]}, {"_id": 0})
                if not d or d.get("current_lat") is None:
                    continue
                if r["status"] == "in_progress":
                    target_lat, target_lng = r["drop_lat"], r["drop_lng"]
                else:
                    target_lat, target_lng = r["pickup_lat"], r["pickup_lng"]
                dx = target_lat - d["current_lat"]
                dy = target_lng - d["current_lng"]
                step = 0.0008
                dist = math.hypot(dx, dy)
                if dist < step:
                    new_lat, new_lng = target_lat, target_lng
                else:
                    new_lat = d["current_lat"] + dx / dist * step
                    new_lng = d["current_lng"] + dy / dist * step
                await db.users.update_one({"id": r["driver_id"]},
                                          {"$set": {"current_lat": new_lat, "current_lng": new_lng}})
        except Exception as e:
            logger.error(f"sim: {e}")
        await asyncio.sleep(3)


@app.on_event("startup")
async def startup():
    asyncio.create_task(simulate_driver_movement())
    logger.info("RideGo backend started.")


@app.on_event("shutdown")
async def shutdown():
    client.close()


@api.get("/")
async def root():
    return {"app": "RideGo", "version": "1.0.0"}


app.include_router(api)
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)