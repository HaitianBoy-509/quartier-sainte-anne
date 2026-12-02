#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "HaitiNeighborhood.generated.h"

class UStaticMesh;
class UMaterialInterface;

UCLASS()
class HAITIOPENWORLD_API AHaitiNeighborhood : public AActor
{
	GENERATED_BODY()

public:
	AHaitiNeighborhood();

	virtual void BeginPlay() override;

private:
	void Build();
	void AddBox(UStaticMesh* Cube, UMaterialInterface* Base, const FVector& Location, const FVector& Scale, const FLinearColor& Color, bool bBlocking);

	UPROPERTY()
	TObjectPtr<USceneComponent> Root;
};
