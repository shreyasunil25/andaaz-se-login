"""Bedrock vision analysis tool for Strands agent.

This tool sends a cooking video frame to Amazon Bedrock Nova Lite
and returns structured visual observations.
"""

import base64
import boto3
from strands import tool


@tool
def inspect_cooking_frame(timestamp: float, image_path: str) -> str:
    """
    Analyse a cooking video frame through Amazon Bedrock Nova Lite.
    
    Args:
        timestamp: Timestamp in seconds from the start of the video
        image_path: Path to the frame image file
    
    Returns:
        Structured visual observations identifying ingredients,
        cooking vessel, action, colour/texture changes, and uncertainties.
    """
    # Read and encode the frame image
    with open(image_path, "rb") as f:
        image_bytes = f.read()
    image_b64 = base64.b64encode(image_bytes).decode('utf-8')
    
    # Bedrock Converse API call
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
                            "You are analyzing a cooking video frame. Identify: "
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
