#pragma once

#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "HaitiGameMode.generated.h"

UCLASS()
class HAITIOPENWORLD_API AHaitiGameMode : public AGameModeBase
{
	GENERATED_BODY()

public:
	AHaitiGameMode();

	virtual void StartPlay() override;
	virtual void RestartPlayer(AController* NewPlayer) override;
};
