"""Recipe agent that orchestrates transcript retrieval and visual inspection.

The andaaz Se Strands agent combines speech-based transcript information
with vision-based frame analysis to produce structured recipe steps with
evidence tracking and uncertainty handling. Output is validated Pydantic JSON.
"""

import json
import sys
import os
import re
from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field
from strands import Agent, tool
from strands.models import BedrockModel


# --- Pydantic Models for Structured Recipe Output ---

class IngredientChanged(BaseModel):
    """An ingredient mentioned in either transcript or visual observations."""
    name: str = Field(..., description="Ingredient name (Hinglish or English)")
    source: str = Field(..., description="How this ingredient was detected: 'transcript', 'vision', or 'both'")
    confidence: str = Field(..., description="Confidence level: 'high', 'medium', 'low'")


class EvidenceClassification(BaseModel):
    """Evidence source classification for a recipe step."""
    speech: bool = Field(..., description="True if transcript supports this step")
    vision: bool = Field(..., description="True if visual observation supports this step")
    classification: str = Field(
        ..., 
        description="'speech_supported', 'vision_only', 'speech_only', or 'uncertain'"
    )
    confidence: str = Field(..., description="'high', 'medium', or 'low'")
    notes: str = Field(
        default="", 
        description="Human-readable explanation of the classification"
    )


class RecipeStep(BaseModel):
    """A single structured recipe step with evidence tracking."""
    timestamp: float = Field(..., description="Timestamp in seconds from video start")
    instruction: str = Field(
        ..., 
        description="Original spoken instruction (preserved Hinglish wording)"
    )
    ingredients: List[IngredientChanged] = Field(
        default_factory=list,
        description="Ingredients changed, with source and confidence"
    )
    action: Optional[str] = Field(
        None, 
        description="Action verb (add, stir, cook, etc.) if identifiable"
    )
    evidence: EvidenceClassification = Field(
        ..., 
        description="Evidence source classification"
    )
    confidence: str = Field(..., description="'high', 'medium', or 'low' overall step confidence")
    uncertainty: str = Field(
        ..., 
        description="Explicit uncertainty description, or 'None' if fully supported"
    )


class StructuredRecipe(BaseModel):
    """Complete structured recipe output."""
    recipe_title: str = Field(
        default="Unidentified dish", 
        description="Title inferred from instructions, or 'Unidentified dish'"
    )
    language: str = Field(
        default="Hinglish",
        description="Language code: 'Hinglish', 'Hindi', 'English'"
    )
    steps: List[RecipeStep] = Field(
        ..., 
        description="Structured recipe steps with evidence tracking"
    )
    total_steps: int = Field(
        ..., 
        description="Total number of steps"
    )
    generated_at: str = Field(
        default_factory=lambda: __import__('datetime').datetime.now().isoformat(),
        description="ISO-format generation timestamp"
    )


# --- Live context (set per request; avoids demo fixture for real jobs) ---
_LIVE_TRANSCRIPT_SEGMENTS: List[Dict[str, Any]] = []
_LIVE_VISUAL_OBSERVATIONS: Dict[float, Dict[str, Any]] = {}


def set_live_context(transcript_segments: List[Dict[str, Any]], visual_observations: Dict[float, Dict[str, Any]]):
    """Set live transcript/visual context for the current recipe generation request."""
    global _LIVE_TRANSCRIPT_SEGMENTS, _LIVE_VISUAL_OBSERVATIONS
    _LIVE_TRANSCRIPT_SEGMENTS = transcript_segments
    _LIVE_VISUAL_OBSERVATIONS = visual_observations


def clear_live_context():
    global _LIVE_TRANSCRIPT_SEGMENTS, _LIVE_VISUAL_OBSERVATIONS
    _LIVE_TRANSCRIPT_SEGMENTS = []
    _LIVE_VISUAL_OBSERVATIONS = {}


def _normalize_transcript_segments(segments: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    normalized = []
    for seg in segments:
        text = (seg.get("text") or "").strip()
        if not text:
            continue
        ts = seg.get("timestamp", seg.get("start", 0.0))
        try:
            ts = float(ts)
        except Exception:
            ts = 0.0
        normalized.append({
            "timestamp": ts,
            "text": text,
            "action_type": seg.get("action_type", "unknown")
        })
    return normalized


# --- Tool: get_transcript_segments ---

@tool
def get_transcript_segments() -> str:
    """Retrieve timestamped transcript segments for the current cooking video.
    
    Uses live job transcript when provided by the API. Falls back to demo fixture
    only when no live context is set (local demo/testing).
    """
    import json, os
    if _LIVE_TRANSCRIPT_SEGMENTS:
        return json.dumps(_normalize_transcript_segments(_LIVE_TRANSCRIPT_SEGMENTS))

    transcript_path = os.path.join(
        os.path.dirname(__file__), '..', 'demo_data', 'cooking_vid', 'analysis', 'transcript.json'
    )
    if os.path.exists(transcript_path):
        with open(transcript_path, 'r') as f:
            data = json.load(f)
        segments = data.get('segments', [])
        if segments:
            # Normalize keys: convert start->timestamp, preserve text
            normalized = []
            for seg in segments:
                normalized.append({
                    'timestamp': seg.get('start', seg.get('timestamp', 0)),
                    'text': seg.get('text', ''),
                    'action_type': seg.get('action_type', 'unknown')
                })
            return json.dumps(normalized)
    # Fallback to fixture for testing
    return """
    [
        {"timestamp": 0.0, "text": "Carrots washed", "action_type": "opening"},
        {"timestamp": 12.4, "text": "Ab gajar daal do", "action_type": "ingredient"},
        {"timestamp": 35.1, "text": "Thoda aur bhuno", "action_type": "action"},
        {"timestamp": 55.2, "text": "Ab doodh daal do", "action_type": "liquid"}
    ]
    """


# --- Tool: inspect_cooking_frame ---

@tool
def inspect_cooking_frame(timestamp: float, image_path: str = "") -> str:
    """Analyse a cooking video frame through Amazon Bedrock Nova Lite.

    Args:
        timestamp: Timestamp in seconds from the start of the video
        image_path: Path to the frame image file (optional when live context has precomputed observations)
    """
    import base64
    import boto3

    # Prefer precomputed live observations (from uploaded video pipeline)
    if _LIVE_VISUAL_OBSERVATIONS:
        closest = find_closest_visual_timestamp(float(timestamp), list(_LIVE_VISUAL_OBSERVATIONS.keys()))
        if closest is not None:
            obs = _LIVE_VISUAL_OBSERVATIONS[closest]
            # Return in the format parse_visual_observations expects
            parts = []
            for k in ["Ingredients visible", "Cooking vessel/utensils", "Cooking action being performed", "Changes in colour and texture", "Uncertainties"]:
                if obs.get(k):
                    parts.append(f"{k}: {obs[k]}")
            return f"Frame at {closest}s: " + ("; ".join(parts) if parts else str(obs))

    if not image_path or not os.path.exists(image_path):
        return f"Frame at {timestamp}s: No frame available for this timestamp. Uncertainties: visual evidence unavailable."

    with open(image_path, "rb") as f:
        image_bytes = f.read()

    bedrock = boto3.client(
        "bedrock-runtime",
        region_name="ap-southeast-2"
    )

    response = bedrock.converse(
        modelId="apac.amazon.nova-lite-v1:0",
        messages=[
            {
                "role": "user",
                "content": [
                    {
                        "image": {
                            "format": "jpeg",
                            "source": {"bytes": image_bytes}
                        }
                    },
                    {
                        "text": (
                            "You are analyzing a cooking video frame at " +
                            str(timestamp) + "s. Identify: "
                            "1) Ingredients visible, "
                            "2) Cooking vessel/utensils, "
                            "3) Cooking action being performed, "
                            "4) Changes in colour and texture, "
                            "5) Any uncertainties. "
                            "Be concise and factual - only describe what you can actually see, "
                            "don't invent recipe details. "
                            "Return the results as a structured list."
                        )
                    }
                ]
            }
        ],
        inferenceConfig={
            "temperature": 0.2,
            "maxTokens": 1000
        }
    )

    result = response["output"]["message"]["content"][0]["text"]
    return f"Frame at {timestamp}s: {result}"


# --- Helper Functions ---

def parse_visual_observations(result_text: str) -> dict:
    """Parse the structured visual observations from the tool output."""
    match = re.search(r'Frame at [\d.]+s: (.*)', result_text)
    if not match:
        return {}
    
    observations_str = match.group(1)
    result = {}
    
    for category in ["Ingredients visible", "Cooking vessel/utensils",
                     "Cooking action being performed", "Changes in colour and texture",
                     "Uncertainties"]:
        cat_match = re.search(rf'{re.escape(category)}: (.+)$', observations_str, re.MULTILINE | re.DOTALL)
        if cat_match:
            result[category] = cat_match.group(1).strip()
    
    return result


def extract_ingredients(transcript_text: str, visual: dict) -> List[IngredientChanged]:
    """Extract ingredients changed based on transcript and visual observations.
    
    Returns IngredientChanged objects with source and confidence.
    """
    ingredients = []
    text = transcript_text.lower()
    
    # Check transcript for ingredient mentions (Hinglish keywords)
    ingredient_keywords = {
        'gajar': 'carrot', 'carrot': 'carrot',
        'doodh': 'milk', 'milk': 'milk',
        'pyaaz': 'onion', 'onion': 'onion',
        'tamaatar': 'tomato', 'tomato': 'tomato',
        'palak': 'spinach', 'spinach': 'spinach',
        'zeera': 'cumin', 'cumin': 'cumin',
        'mirch': 'pepper', 'pepper': 'pepper',
        'namak': 'salt', 'salt': 'salt',
        'haldi': 'turmeric', 'turmeric': 'turmeric',
    }
    
    # Check transcript ingredients
    for kw_hinglish, kw_english in ingredient_keywords.items():
        if kw_hinglish in text:
            # Check if also visible in visual
            vis_ingredients = visual.get('Ingredients visible', '')
            vis_lower = vis_ingredients.lower() if vis_ingredients else ''
            if kw_hinglish in vis_lower or kw_english in vis_lower:
                ingredients.append(IngredientChanged(
                    name=kw_english,
                    source='both',
                    confidence='high'
                ))
            else:
                ingredients.append(IngredientChanged(
                    name=kw_english,
                    source='transcript',
                    confidence='medium'
                ))
    
    # Add visually observed ingredients (that aren't already listed)
    vis_ingredients = visual.get('Ingredients visible', '')
    if vis_ingredients:
        for word in vis_ingredients.lower().split(','):
            word = word.strip()
            if word and word not in [i.name.lower() for i in ingredients]:
                # Determine source
                source = 'vision'
                conf = 'low'
                # Check if also in transcript
                for kw_hinglish, kw_english in ingredient_keywords.items():
                    if kw_hinglish == word.lower() or kw_english == word.lower():
                        source = 'both'
                        conf = 'medium'
                        break
                ingredients.append(IngredientChanged(
                    name=word,
                    source=source,
                    confidence=conf
                ))
    
    return ingredients


def ingredients_to_list(ingredients: List[IngredientChanged]) -> List[str]:
    """Convert IngredientChanged objects to a simple list of names."""
    return [i.name for i in ingredients]


def find_closest_visual_timestamp(target_ts: float, visual_timestamps: list) -> Optional[float]:
    """Find the closest visual timestamp to the target transcript timestamp."""
    if not visual_timestamps:
        return None
    
    best_match = None
    best_diff = float('inf')
    
    for ts in visual_timestamps:
        diff = abs(target_ts - ts)
        if diff < best_diff:
            best_diff = diff
            best_match = ts
    
    # Accept if within 1 second tolerance
    if best_diff <= 1.0:
        return best_match
    return None


def classify_evidence(transcript_entry, visual: dict) -> EvidenceClassification:
    """Classify the evidence relationship between a transcript entry and visual observations.
    
    Rules:
    - speech: True if the transcript contains this instruction (always True for our use case)
    - vision: True if the visual observations confirm the transcript claims
    - classification: follows the table:
        - speech=True, vision=True -> speech_supported
        - speech=True, vision=False -> speech_only
        - speech=False, vision=True -> vision_only
        - speech=False, vision=False -> uncertain
    - uncertainty: describes disagreements and missing evidence
    """
    # speech: always True when we have a transcript entry for this step
    # The transcript entry is what we're classifying, so speech is inherently True
    speech = True
    
    # vision: check if visual observations confirm the transcript claims
    text = transcript_entry['text'].lower()
    ingredients_visible = visual.get('Ingredients visible', '')
    action_visible = visual.get('Cooking action being performed', '')
    
    # Check for word-level overlap between transcript and visual
    transcript_words = set(text.split())
    visible_words = set(ingredients_visible.lower().split()) if ingredients_visible else set()
    
    # Specific ingredient keywords from transcript
    transcript_ingredient_keywords = ['gajar', 'carrot', 'doodh', 'milk', 'pyaaz', 'onion',
                                      'tamaatar', 'tomato', 'palak', 'spinach', 'zeera', 'cumin']
    transcript_has_ingredient = any(kw in visible_words for kw in transcript_ingredient_keywords)
    
    # Check if transcript action verbs appear in visual action
    action_lower = transcript_entry.get('action_type', '').lower() if transcript_entry.get('action_type') else ''
    action_verbs = ['bhuno', 'bhoon', 'fry', 'sauté', 'daal', 'add', 'cook', 'stir', 'mix']
    transcript_has_action = any(verb in action_lower for verb in action_verbs)
    
    # General word overlap count
    overlap_count = len(transcript_words & visible_words)
    
    # Determine vision boolean: visual confirms transcript claims
    vision = transcript_has_ingredient or transcript_has_action or overlap_count >= 2
    
    # Decision logic - follow the Speech/Vision/Classification table
    if speech and vision:
        classification = "speech_supported"
    elif speech and not vision:
        classification = "speech_only"
    elif not speech and vision:
        classification = "vision_only"
    else:
        classification = "uncertain"
    
    # Build uncertainty description
    if classification == "speech_supported":
        uncertainty = "None"
    elif classification == "speech_only":
        # Transcript claims something visual doesn't confirm
        # Check for specific ingredient mismatches
        transcript_ingredient_keywords = ['gajar', 'carrot', 'doodh', 'milk', 'pyaaz', 'onion',
                                          'tamaatar', 'tomato', 'palak', 'spinach', 'zeera', 'cumin']
        missing_ingredients = [kw for kw in transcript_ingredient_keywords if kw in text and kw not in ''.join(visible_words).lower()]
        if missing_ingredients:
            uncertainty = f"Transcript mentions {' + '.join(missing_ingredients)}, but these are not visually confirmed. Visual: {ingredients_visible[:80]}..."
        else:
            uncertainty = "Transcript claims confirmed verbally but not visually observed"
    elif classification == "vision_only":
        uncertainty = "Transcript does not contain claims visually confirmed, or transcript silent on this step"
    else:  # uncertain
        uncertainty = "Insufficient evidence from both sources"
    
    return EvidenceClassification(
        speech=speech,
        vision=vision,
        classification=classification,
        confidence="low",
        notes=uncertainty
    )


def generate_recipe_steps(transcripts: list, visual_results: dict) -> List[Dict[str, Any]]:
    """Generate structured recipe steps from transcript entries and visual observations."""
    recipe_steps = []
    visual_timestamps = list(visual_results.keys())
    
    for entry in transcripts:
        ts = entry['timestamp']
        text = entry['text']
        action_type = entry['action_type']
        
        # Find the closest visual timestamp within tolerance
        closest_ts = find_closest_visual_timestamp(ts, visual_timestamps)
        visual = visual_results.get(closest_ts, {}) if closest_ts else {}
        
        # Classify evidence using Pydantic model
        classification = classify_evidence(entry, visual)
        
        # Extract ingredients changed (objects with source/confidence)
        ingredients = extract_ingredients(entry['text'], visual)
        
        # Determine action
        action_map = {
            'opening': None,
            'ingredient': 'add',
            'action': 'cook',
            'liquid': 'add'
        }
        action = action_map.get(action_type)
        
        # Build uncertainty description
        if classification.classification == "speech_supported":
            uncertainty = "None"
        elif classification.classification == "uncertain":
            uncertainty = classification.notes
        else:
            uncertainty = f"Transcript ('{entry['text']}') {classification.classification} visually"
        
        step = {
            "timestamp": entry['timestamp'],
            "instruction": entry['text'],
            "ingredients": [i.model_dump() for i in ingredients],
            "action": action,
            "evidence": {
                "speech": classification.speech,
                "vision": classification.vision,
                "classification": classification.classification,
                "confidence": classification.confidence,
                "notes": classification.notes,
            },
            "confidence": classification.confidence,
            "uncertainty": uncertainty
        }
        recipe_steps.append(step)
    
    return recipe_steps


def validate_recipe_steps(steps: List[Dict[str, Any]]) -> List[RecipeStep]:
    """Validate and convert dict steps to Pydantic RecipeStep models."""
    validated_steps = []
    for step_dict in steps:
        try:
            step = RecipeStep(**step_dict)
            validated_steps.append(step)
        except Exception as e:
            print(f"Warning: Step validation warning: {e}")
            validated_steps.append(RecipeStep(
                timestamp=step_dict.get('timestamp', 0),
                instruction=step_dict.get('instruction', ''),
                ingredients=[],
                action=step_dict.get('action'),
                evidence=EvidenceClassification(
                    speech=False, vision=False, classification="uncertain",
                    confidence="low", notes="Step validation failed"
                ),
                confidence="low",
                uncertainty="Step validation error"
            ))
    return validated_steps


# --- Agent Creation ---

def create_recipe_agent():
    """Create a Strands agent with transcript and vision tools."""
    model = BedrockModel(
        model_id="apac.amazon.nova-lite-v1:0",
        region_name="ap-southeast-2",
        temperature=0.2,
    )

    agent = Agent(
        model=model,
        tools=[get_transcript_segments, inspect_cooking_frame],
        system_prompt=(
            "You are a cooking-video analysis agent for Andaaz Se. "
            "Use the available tools when requested. "
            "Never invent transcript content or timestamps. "
            "When comparing speech and visual evidence, classify each instruction as:\n"
            "  - 'speech_supported': transcript and vision share significant content (2+ words overlap, or ingredient match)\n"
            "  - 'speech_only': transcript mentions content not visually confirmed, or only 1 word overlap\n"
            "  - 'vision_only': no transcript content visually confirmed\n"
            "  - 'uncertain': phrase like 'thoda sa' inherently imprecise, or no clear match\n"
            "Always preserve original Hinglish wording from the transcript. "
            "Report uncertainties explicitly rather than inventing details. "
            "If a transcript claim cannot be visually verified, mark it as 'speech_only' or 'uncertain' "
            "with low confidence and describe what the visual actually shows. "
            "Return all recipe steps as structured JSON matching the RecipeStep schema, "
            "with instruction, timestamp, ingredients, action, evidence classification, confidence, and uncertainty fields."
        ),
    )

    return agent


# --- Demonstration Function ---

def demonstrate_structured_recipe():
    """Demonstrate the full pipeline producing structured JSON output."""
    import datetime
    
    print("=" * 70)
    print("ANDAAZ SE STRANDS AGENT: STRUCTURED RECIPE GENERATION DEMONSTRATION")
    print("=" * 70)
    print()
    
    # Step 1: Get transcript
    print("STEP 1: Retrieving transcript segments...")
    agent = create_recipe_agent()
    
    result = agent("Call get_transcript_segments and list the four "
                   "timestamped cooking instructions in chronological order.")
    
    output_str = str(result)
    json_match = re.search(r'\[.*\]', output_str, re.DOTALL)
    transcripts = json.loads(json_match.group(0)) if json_match else []
    
    print(f"   Retrieved {len(transcripts)} transcript entries")
    for t in transcripts:
        print(f"   - {t['timestamp']}s: '{t['text']}' ({t['action_type']})")
    print()
    
    # Step 2: Inspect cooking frames at key timestamps
    print("STEP 2: Inspecting cooking frames at key timestamps...")
    frame_paths = {
        0.0: "/home/sahitwik/Public/andaaz-se/frame_verify.jpg",
        12.0: "/home/sahitwik/Public/andaaz-se/cooking_frame_12s.jpg",
        35.0: "/home/sahitwik/Public/andaaz-se/frame_verify.jpg",
        55.0: None
    }
    
    visual_results = {}
    for ts, frame_path in frame_paths.items():
        if frame_path and os.path.exists(frame_path):
            result = inspect_cooking_frame(ts, frame_path)
            visual_results[ts] = parse_visual_observations(result)
            print(f"   Frame at {ts}s: Parsed visual observations")
        else:
            print(f"   Frame at {ts}s: Would extract via ffmpeg")
    
    # Also get the 12s frame result directly
    if 12.0 in visual_results:
        print(f"   12s visual: {visual_results[12.0]}")
    print()
    
    # Step 3: Generate structured recipe steps
    print("STEP 3: Generating structured recipe steps with Pydantic validation...")
    print("-" * 70)
    
    # Generate steps as dicts
    raw_steps = generate_recipe_steps(transcripts, visual_results)
    
    print(f"   Raw steps generated: {len(raw_steps)}")
    for i, step in enumerate(raw_steps):
        print(f"   Step {i+1}: {json.dumps(step, indent=2)[:150]}...")
    
    # Validate with Pydantic
    validated_steps = validate_recipe_steps(raw_steps)
    
    # Build final structured recipe
    total_steps = len(validated_steps)
    recipe_title = "Unidentified dish"
    
    # Create structured recipe
    structured_recipe = StructuredRecipe(
        recipe_title=recipe_title,
        language="Hinglish",
        steps=validated_steps,
        total_steps=total_steps
    )
    
    # Output as JSON
    json_output = structured_recipe.model_dump_json(indent=2)
    
    print("   Structured recipe steps:")
    for i, step in enumerate(validated_steps, 1):
        print(f"")
        print(f"   Step {i}:")
        print(f"     timestamp: {step.timestamp}s")
        print(f"     instruction: '{step.instruction}'")
        print(f"     ingredients: {', '.join(step.ingredients) if step.ingredients else 'None'}")
        print(f"     action: {step.action if step.action else 'None'}")
        print(f"     evidence: speech={step.evidence.speech}, vision={step.evidence.vision}")
        print(f"     evidence class: {step.evidence.classification}")
        print(f"     confidence: {step.evidence.confidence}")
        print(f"     uncertainty: {step.uncertainty}")
    
    print()
    print("   JSON Output:")
    print("   " + json_output[:500] + ("..." if len(json_output) > 500 else ""))
    print()
    
    print("=" * 70)
    print("FULL JSON OUTPUT")
    print("=" * 70)
    print(json_output)
    print("=" * 70)
    
    return structured_recipe


if __name__ == "__main__":
    demonstrate_structured_recipe()
